import android.net.LocalSocket;
import android.net.LocalSocketAddress;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.lang.reflect.Method;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;

/**
 * Lightweight same-process LocalSocket <-> 127.0.0.1 TCP bridge for scrcpy-server v3.3.3.
 *
 * Runs official unmodified `com.genymobile.scrcpy.Server.main()` on the process main thread
 * while bridging its abstract Unix sockets (`scrcpy_<scid>`) over loopback TCP (`127.0.0.1`)
 * to the phone plugin's authenticated local receiver (bypassing Android's SELinux restriction
 * on untrusted_app -> shell Unix domain sockets).
 *
 * Usage:
 *   CLASSPATH=scrcpy-server.jar:dsh-scrcpy-tcp-bridge.jar \
 *     app_process / DshScrcpyTcpBridge <tcpPort> <token> <scidHex8> <hasAudio:0|1> <hasControl:0|1> <scrcpyArgs...>
 */
public final class DshScrcpyTcpBridge {
    private static final int BUFFER_SIZE = 65536;

    public static void main(String[] args) throws Exception {
        if (args.length < 6) {
            System.err.println("Usage: DshScrcpyTcpBridge <tcpPort> <token> <scidHex8> <hasAudio> <hasControl> <scrcpyArgs...>");
            System.exit(2);
            return;
        }

        final int tcpPort = Integer.parseInt(args[0]);
        final String token = args[1];
        final String scidHex = args[2].toLowerCase();
        final boolean hasAudio = "1".equals(args[3]);
        final boolean hasControl = "1".equals(args[4]);
        final String[] scrcpyArgs = Arrays.copyOfRange(args, 5, args.length);
        final String socketName = (scidHex.isEmpty() || "0".equals(scidHex))
                ? "scrcpy"
                : ("scrcpy_" + scidHex);

        // Start LocalSocket <-> 127.0.0.1 TCP bridge on a worker thread so Server.main() owns the main thread
        Thread bridgeThread = new Thread(() -> {
            try {
                runBridge(tcpPort, token, socketName, hasAudio, hasControl);
            } catch (Throwable t) {
                t.printStackTrace(System.err);
            } finally {
                System.exit(0);
            }
        }, "dsh-scrcpy-tcp-bridge");
        bridgeThread.setDaemon(true);
        bridgeThread.start();

        // Run official unmodified com.genymobile.scrcpy.Server on the original main thread
        try {
            Class<?> serverClass = Class.forName("com.genymobile.scrcpy.Server");
            Method mainMethod = serverClass.getMethod("main", String[].class);
            mainMethod.invoke(null, (Object) scrcpyArgs);
        } catch (Throwable t) {
            t.printStackTrace(System.err);
            System.exit(10);
        }
        System.exit(0);
    }

    private static void runBridge(
            int tcpPort,
            String token,
            String socketName,
            boolean hasAudio,
            boolean hasControl
    ) throws IOException {
        LocalSocket videoLocal = connectLocalWithRetry(socketName, 6000);
        InputStream videoIn = videoLocal.getInputStream();
        // Consume 1-byte dummy byte sent by scrcpy-server when tunnel_forward=true & send_dummy_byte=true
        int dummy = videoIn.read();
        if (dummy < 0) {
            throw new IOException("scrcpy-server closed video socket before dummy byte");
        }

        LocalSocket audioLocal = hasAudio ? connectLocalWithRetry(socketName, 3000) : null;
        LocalSocket controlLocal = hasControl ? connectLocalWithRetry(socketName, 3000) : null;

        Socket videoTcp = openAuthenticatedTcp(tcpPort, token, "video");
        Socket audioTcp = (audioLocal != null) ? openAuthenticatedTcp(tcpPort, token, "audio") : null;
        Socket controlTcp = (controlLocal != null) ? openAuthenticatedTcp(tcpPort, token, "control") : null;

        if (audioLocal != null && audioTcp != null) {
            final InputStream aIn = audioLocal.getInputStream();
            final OutputStream aOut = audioTcp.getOutputStream();
            Thread audioPump = new Thread(() -> pumpQuietly(aIn, aOut, false), "bridge-audio");
            audioPump.setDaemon(true);
            audioPump.start();
        }

        if (controlLocal != null && controlTcp != null) {
            final InputStream cTcpIn = controlTcp.getInputStream();
            final OutputStream cLocalOut = controlLocal.getOutputStream();
            final InputStream cLocalIn = controlLocal.getInputStream();
            final OutputStream cTcpOut = controlTcp.getOutputStream();

            Thread ctrlDown = new Thread(() -> pumpQuietly(cTcpIn, cLocalOut, false), "bridge-ctrl-in");
            ctrlDown.setDaemon(true);
            ctrlDown.start();

            Thread ctrlUp = new Thread(() -> pumpQuietly(cLocalIn, cTcpOut, false), "bridge-ctrl-out");
            ctrlUp.setDaemon(true);
            ctrlUp.start();
        }

        // Watch for TCP receiver closing video socket (even if screen is static and videoIn.read() is blocked)
        final InputStream vTcpIn = videoTcp.getInputStream();
        Thread closeWatcher = new Thread(() -> {
            try {
                while (vTcpIn.read() >= 0) {
                    // Drain any keepalive bytes if sent.
                }
            } catch (IOException ignored) {
            } finally {
                System.exit(0);
            }
        }, "bridge-close-watch");
        closeWatcher.setDaemon(true);
        closeWatcher.start();

        pumpQuietly(videoIn, videoTcp.getOutputStream(), true);
    }

    private static LocalSocket connectLocalWithRetry(String name, long timeoutMs) throws IOException {
        long deadline = System.currentTimeMillis() + timeoutMs;
        IOException lastErr = null;
        while (System.currentTimeMillis() < deadline) {
            LocalSocket sock = new LocalSocket();
            try {
                sock.connect(new LocalSocketAddress(name, LocalSocketAddress.Namespace.ABSTRACT));
                return sock;
            } catch (IOException e) {
                lastErr = e;
                try {
                    sock.close();
                } catch (IOException ignored) {
                }
                try {
                    Thread.sleep(35);
                } catch (InterruptedException ie) {
                    Thread.currentThread().interrupt();
                    throw new IOException("Interrupted waiting for scrcpy socket", ie);
                }
            }
        }
        throw (lastErr != null) ? lastErr : new IOException("Timed out connecting to @" + name);
    }

    private static Socket openAuthenticatedTcp(int port, String token, String role) throws IOException {
        Socket sock = new Socket();
        sock.setTcpNoDelay(true);
        sock.connect(new InetSocketAddress("127.0.0.1", port), 3000);
        String header = "DSH_SCRCPY_V1 " + token + " " + role + "\n";
        OutputStream out = sock.getOutputStream();
        out.write(header.getBytes(StandardCharsets.US_ASCII));
        out.flush();
        return sock;
    }

    private static void pumpQuietly(InputStream in, OutputStream out, boolean exitOnEof) {
        byte[] buf = new byte[BUFFER_SIZE];
        try {
            int n;
            while ((n = in.read(buf)) >= 0) {
                if (n > 0) {
                    out.write(buf, 0, n);
                    out.flush();
                }
            }
        } catch (IOException ignored) {
        } finally {
            try {
                out.flush();
            } catch (IOException ignored) {
            }
            if (exitOnEof) {
                System.exit(0);
            }
        }
    }
}
