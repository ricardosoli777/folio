package app.folio.reader;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ContentResolver;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.OpenableColumns;
import android.util.Base64;
import android.view.ViewGroup;
import android.webkit.JavascriptInterface;
import android.webkit.MimeTypeMap;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;

import org.json.JSONObject;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.io.RandomAccessFile;
import java.util.Locale;

public class QuickReaderActivity extends Activity {

    private static final int PAPER_COLOR = 0xFFE7DEC9;
    private static final int CHUNK_SIZE_BYTES = 256 * 1024;
    private static final long MAX_CACHE_AGE_MS = 60L * 60L * 1000L;
    private static final int REQUEST_SAVE_AS = 4102;

    private static class DocumentEntry {
        final File file;
        final String name;
        final String mimeType;
        final long size;

        DocumentEntry(File file, String name, String mimeType, long size) {
            this.file = file;
            this.name = name;
            this.mimeType = mimeType;
            this.size = size;
        }
    }

    private WebView webView;
    private volatile DocumentEntry currentDoc;
    private boolean pageLoaded = false;
    private boolean triedCacheFallback = false;

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        DocumentEntry entry = readIncomingDocument(getIntent());
        if (entry == null) {
            Toast.makeText(this, "Não foi possível abrir este arquivo.", Toast.LENGTH_LONG).show();
            finish();
            return;
        }
        currentDoc = entry;

        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(PAPER_COLOR);

        webView = new WebView(this);
        webView.setBackgroundColor(PAPER_COLOR);

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setLoadWithOverviewMode(true);
        settings.setUseWideViewPort(true);
        settings.setSupportZoom(true);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setCacheMode(WebSettings.LOAD_DEFAULT);

        webView.setWebChromeClient(new WebChromeClient());
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                String host = uri != null ? uri.getHost() : null;
                if (host != null && host.equalsIgnoreCase(BuildConfig.FOLIO_APP_HOST)) {
                    return false;
                }
                if (uri != null && ("http".equalsIgnoreCase(uri.getScheme()) || "https".equalsIgnoreCase(uri.getScheme()))) {
                    try {
                        startActivity(new Intent(Intent.ACTION_VIEW, uri));
                    } catch (Exception ignored) {
                        // ignore
                    }
                    return true;
                }
                return false;
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                pageLoaded = true;
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (request != null && request.isForMainFrame() && !triedCacheFallback) {
                    triedCacheFallback = true;
                    view.getSettings().setCacheMode(WebSettings.LOAD_CACHE_ELSE_NETWORK);
                    view.loadUrl(buildReaderUrl());
                }
            }
        });

        webView.addJavascriptInterface(new FolioNativeBridge(), "FolioNativeReader");

        root.addView(
                webView,
                new FrameLayout.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT,
                        ViewGroup.LayoutParams.MATCH_PARENT
                )
        );
        setContentView(root);

        webView.loadUrl(buildReaderUrl());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);

        DocumentEntry entry = readIncomingDocument(intent);
        if (entry == null) {
            Toast.makeText(this, "Não foi possível abrir este arquivo.", Toast.LENGTH_LONG).show();
            return;
        }
        currentDoc = entry;

        if (webView != null) {
            if (pageLoaded) {
                webView.evaluateJavascript(
                        "window.__folioLoadNativeFile && window.__folioLoadNativeFile();",
                        null
                );
            } else {
                triedCacheFallback = false;
                webView.loadUrl(buildReaderUrl());
            }
        }
    }

    @SuppressWarnings("deprecation")
    @Override
    public void onBackPressed() {
        finish();
    }

    @SuppressWarnings("deprecation")
    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode != REQUEST_SAVE_AS || resultCode != Activity.RESULT_OK || data == null) {
            return;
        }
        Uri destUri = data.getData();
        DocumentEntry doc = currentDoc;
        if (destUri == null || doc == null) {
            return;
        }

        try (InputStream in = new FileInputStream(doc.file);
             OutputStream out = getContentResolver().openOutputStream(destUri)) {
            if (out == null) {
                Toast.makeText(this, "Não foi possível salvar este arquivo.", Toast.LENGTH_LONG).show();
                return;
            }
            byte[] buf = new byte[16384];
            int read;
            while ((read = in.read(buf)) != -1) {
                out.write(buf, 0, read);
            }
            out.flush();
            Toast.makeText(this, "Arquivo salvo!", Toast.LENGTH_SHORT).show();
        } catch (Exception e) {
            Toast.makeText(this, "Não foi possível salvar este arquivo.", Toast.LENGTH_LONG).show();
        }
    }

    @Override
    protected void onDestroy() {
        if (webView != null) {
            try {
                webView.removeJavascriptInterface("FolioNativeReader");
                webView.stopLoading();
                webView.destroy();
            } catch (Exception ignored) {
                // ignore
            }
            webView = null;
        }
        super.onDestroy();
    }

    private String buildReaderUrl() {
        return "https://" + BuildConfig.FOLIO_APP_HOST + "/?native_reader=1&t=" + System.currentTimeMillis();
    }

    private class FolioNativeBridge {
        @JavascriptInterface
        public String getFileMetaJson() {
            DocumentEntry doc = currentDoc;
            if (doc == null) return "";
            try {
                int totalChunks = (int) Math.max(1, (doc.size + CHUNK_SIZE_BYTES - 1) / CHUNK_SIZE_BYTES);
                JSONObject meta = new JSONObject();
                meta.put("name", doc.name);
                meta.put("mime", doc.mimeType);
                meta.put("size", doc.size);
                meta.put("chunkSize", CHUNK_SIZE_BYTES);
                meta.put("totalChunks", totalChunks);
                return meta.toString();
            } catch (Exception e) {
                return "";
            }
        }

        @JavascriptInterface
        public String getFileChunkBase64(int index) {
            DocumentEntry doc = currentDoc;
            if (doc == null || index < 0) return "";
            long offset = (long) index * CHUNK_SIZE_BYTES;
            if (doc.size == 0L && index == 0) return "";
            if (offset >= doc.size) return "";

            int toRead = (int) Math.min(CHUNK_SIZE_BYTES, doc.size - offset);
            byte[] buf = new byte[toRead];
            try (RandomAccessFile raf = new RandomAccessFile(doc.file, "r")) {
                raf.seek(offset);
                int totalRead = 0;
                while (totalRead < toRead) {
                    int r = raf.read(buf, totalRead, toRead - totalRead);
                    if (r == -1) break;
                    totalRead += r;
                }
                if (totalRead <= 0) return "";
                return Base64.encodeToString(buf, 0, totalRead, Base64.NO_WRAP);
            } catch (Exception e) {
                return "";
            }
        }

        @JavascriptInterface
        public void openLibrary() {
            runOnUiThread(() -> {
                Intent intent = new Intent(QuickReaderActivity.this, MainActivity.class);
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
                startActivity(intent);
                finish();
            });
        }

        @JavascriptInterface
        public void closeViewer() {
            runOnUiThread(QuickReaderActivity.this::finish);
        }

        @SuppressWarnings("deprecation")
        @JavascriptInterface
        public void saveFileAs(String suggestedName, String mimeType) {
            runOnUiThread(() -> {
                DocumentEntry doc = currentDoc;
                if (doc == null) return;
                String safeName = (suggestedName != null && !suggestedName.trim().isEmpty())
                        ? suggestedName.trim()
                        : doc.name;
                String safeMime = (mimeType != null && !mimeType.trim().isEmpty())
                        ? mimeType.trim()
                        : doc.mimeType;

                Intent saveIntent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                saveIntent.addCategory(Intent.CATEGORY_OPENABLE);
                saveIntent.setType(safeMime);
                saveIntent.putExtra(Intent.EXTRA_TITLE, safeName);
                try {
                    startActivityForResult(saveIntent, REQUEST_SAVE_AS);
                } catch (Exception e) {
                    Toast.makeText(
                            QuickReaderActivity.this,
                            "Não foi possível abrir o seletor de pasta.",
                            Toast.LENGTH_LONG
                    ).show();
                }
            });
        }
    }

    private DocumentEntry readIncomingDocument(Intent intent) {
        Uri uri = extractDocumentUri(intent);
        if (uri == null) return null;

        String mimeType = resolveMimeType(intent, uri);
        File cachedFile = copyUriToQuickCache(uri, mimeType);
        if (cachedFile == null) return null;

        return new DocumentEntry(cachedFile, cachedFile.getName(), mimeType, cachedFile.length());
    }

    private Uri extractDocumentUri(Intent intent) {
        if (intent == null) return null;
        String action = intent.getAction();
        if (Intent.ACTION_VIEW.equals(action)) {
            return intent.getData();
        }
        if (Intent.ACTION_SEND.equals(action)) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                return intent.getParcelableExtra(Intent.EXTRA_STREAM, Uri.class);
            } else {
                return extractStreamLegacy(intent);
            }
        }
        return null;
    }

    @SuppressWarnings("deprecation")
    private Uri extractStreamLegacy(Intent intent) {
        return intent.getParcelableExtra(Intent.EXTRA_STREAM);
    }

    private String resolveMimeType(Intent intent, Uri uri) {
        ContentResolver resolver = getContentResolver();
        String mime = null;
        try {
            mime = resolver.getType(uri);
        } catch (Exception ignored) {
            // ignore
        }
        if (mime == null || mime.isEmpty()) {
            mime = intent.getType();
        }
        if (mime == null || mime.isEmpty()) {
            String ext = MimeTypeMap.getFileExtensionFromUrl(uri.toString());
            if (ext != null && !ext.isEmpty()) {
                mime = MimeTypeMap.getSingleton().getMimeTypeFromExtension(ext.toLowerCase(Locale.ROOT));
            }
        }
        return mime != null && !mime.isEmpty() ? mime : "application/pdf";
    }

    private File copyUriToQuickCache(Uri uri, String mimeType) {
        File cacheDir = new File(getCacheDir(), "quick_open");
        if (!cacheDir.exists() && !cacheDir.mkdirs()) {
            return null;
        }
        cleanupOldFiles(cacheDir);

        String fileName = sanitizeFileName(queryDisplayName(uri), mimeType);
        File targetFile = new File(cacheDir, fileName);

        try (InputStream in = getContentResolver().openInputStream(uri);
             OutputStream out = new FileOutputStream(targetFile)) {
            if (in == null) return null;
            byte[] buf = new byte[16384];
            int read;
            while ((read = in.read(buf)) != -1) {
                out.write(buf, 0, read);
            }
            out.flush();
            return targetFile;
        } catch (Exception e) {
            return null;
        }
    }

    private void cleanupOldFiles(File dir) {
        File[] files = dir.listFiles();
        if (files == null) return;
        long cutoff = System.currentTimeMillis() - MAX_CACHE_AGE_MS;
        for (File f : files) {
            if (f.isFile() && f.lastModified() < cutoff) {
                //noinspection ResultOfMethodCallIgnored
                f.delete();
            }
        }
    }

    private String queryDisplayName(Uri uri) {
        if ("content".equals(uri.getScheme())) {
            try (Cursor cursor = getContentResolver().query(
                    uri,
                    new String[]{OpenableColumns.DISPLAY_NAME},
                    null,
                    null,
                    null
            )) {
                if (cursor != null && cursor.moveToFirst()) {
                    int idx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME);
                    if (idx >= 0) {
                        String name = cursor.getString(idx);
                        if (name != null && !name.trim().isEmpty()) {
                            return name.trim();
                        }
                    }
                }
            } catch (Exception ignored) {
                // fallback below
            }
        }
        String last = uri.getLastPathSegment();
        return (last != null && !last.trim().isEmpty()) ? last.trim() : "documento";
    }

    private String sanitizeFileName(String raw, String mimeType) {
        String clean = raw.replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]", "_").trim();
        if (clean.isEmpty()) {
            clean = "documento";
        }
        if (clean.length() > 140) {
            clean = clean.substring(clean.length() - 140);
        }
        String lower = clean.toLowerCase(Locale.ROOT);
        if (!lower.endsWith(".pdf")
                && !lower.endsWith(".xml")
                && !lower.endsWith(".docx")
                && !lower.endsWith(".xlsx")
                && !lower.endsWith(".xls")
                && !lower.endsWith(".csv")) {
            clean = clean + extensionForMime(mimeType);
        }
        return clean;
    }

    private String extensionForMime(String mimeType) {
        String lower = mimeType.toLowerCase(Locale.ROOT);
        if (lower.contains("xml")) return ".xml";
        if (lower.contains("wordprocessingml")) return ".docx";
        if (lower.contains("spreadsheetml")) return ".xlsx";
        if (lower.contains("ms-excel")) return ".xls";
        if (lower.contains("csv")) return ".csv";
        return ".pdf";
    }
}
