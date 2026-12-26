package com.smartfinances.app;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.Iterator;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/** The app's only way to the internet: requests to Google's sign-in and Drive services, and nowhere else. */
final class Net {
    private static final int MAX = 60 * 1024 * 1024;
    /** Answers waiting for the page to collect them, by request id. */
    static final Map<String, byte[]> ANSWERS = new ConcurrentHashMap<>();

    private Net() {}

    private static boolean allowed(URL u) {
        return "https".equals(u.getProtocol()) && u.getPort() == -1
                && ("oauth2.googleapis.com".equals(u.getHost()) || "www.googleapis.com".equals(u.getHost()));
    }

    /** Returns the HTTP status, or 0 if there was no answer. */
    static int send(String id, String method, String address, String headers, String body) {
        HttpURLConnection c = null;
        try {
            URL url = new URL(address);
            if (!allowed(url)) return 0;
            c = (HttpURLConnection) url.openConnection();
            c.setInstanceFollowRedirects(false);
            c.setConnectTimeout(20000);
            c.setReadTimeout(60000);
            c.setUseCaches(false);
            c.setRequestMethod(method);
            JSONObject h = new JSONObject(headers);
            for (Iterator<String> i = h.keys(); i.hasNext(); ) {
                String k = i.next();
                c.setRequestProperty(k, h.getString(k));
            }
            if (body != null && !body.isEmpty()) {
                byte[] bytes = body.getBytes("UTF-8");
                c.setDoOutput(true);
                c.setFixedLengthStreamingMode(bytes.length);
                OutputStream out = c.getOutputStream();
                out.write(bytes);
                out.close();
            }
            int status = c.getResponseCode();
            InputStream in = status >= 400 ? c.getErrorStream() : c.getInputStream();
            ANSWERS.put(id, in == null ? new byte[0] : read(in));
            return status;
        } catch (Exception e) {
            return 0;
        } finally {
            if (c != null) c.disconnect();
        }
    }

    private static byte[] read(InputStream in) throws IOException {
        try {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[16384];
            for (int n; (n = in.read(buf)) > 0; ) {
                out.write(buf, 0, n);
                if (out.size() > MAX) throw new IOException("too large");
            }
            return out.toByteArray();
        } finally {
            in.close();
        }
    }
}
