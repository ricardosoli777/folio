package app.folio.reader;

import android.app.Activity;
import android.content.ComponentName;
import android.content.ContentResolver;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.provider.OpenableColumns;
import android.util.Base64;
import android.webkit.MimeTypeMap;

import androidx.browser.customtabs.CustomTabColorSchemeParams;
import androidx.browser.customtabs.CustomTabsCallback;
import androidx.browser.customtabs.CustomTabsClient;
import androidx.browser.customtabs.CustomTabsIntent;
import androidx.browser.customtabs.CustomTabsService;
import androidx.browser.customtabs.CustomTabsServiceConnection;
import androidx.browser.customtabs.CustomTabsSession;
import androidx.browser.trusted.TrustedWebActivityIntentBuilder;

import com.google.androidbrowserhelper.trusted.TwaProviderPicker;

import org.json.JSONObject;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.Locale;
import java.util.UUID;

public class MainActivity extends Activity {

    private static final int PAPER_COLOR = 0xFFE7DEC9;
    private static final long MAX_CACHE_AGE_MS = 60L * 60L * 1000L;
    private static final int CHUNK_SIZE_BYTES = 135 * 1024;
    private static final long FALLBACK_TRANSFER_DELAY_MS = 900L;

    private static class PendingFile {
        final String id;
        final File file;
        final String name;
        final String mimeType;
        final long size;

        PendingFile(String id, File file, String name, String mimeType, long size) {
            this.id = id;
            this.file = file;
            this.name = name;
            this.mimeType = mimeType;
            this.size = size;
        }
    }

    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private final Object transferLock = new Object();

    private Uri originUri;
    private String providerPackage;
    private CustomTabsSession session;
    private boolean serviceBound = false;
    private boolean twaLaunched = false;

    private volatile PendingFile pendingFile = null;
    private boolean originValidated = false;
    private boolean navigationFinished = false;
    private boolean channelRequested = false;
    private boolean channelReady = false;
    private boolean fileTransferStarted = false;

    private final Runnable fallbackTransferRunnable = this::startPendingFileTransfer;

    private final CustomTabsCallback customTabsCallback = new CustomTabsCallback() {
        @Override
        public void onRelationshipValidationResult(
                int relation,
                Uri requestedOrigin,
                boolean result,
                Bundle extras
        ) {
            if (relation == CustomTabsService.RELATION_USE_AS_ORIGIN && result) {
                originValidated = true;
                maybeRequestPostMessageChannel();
            }
        }

        @Override
        public void onNavigationEvent(int navigationEvent, Bundle extras) {
            if (navigationEvent == CustomTabsCallback.NAVIGATION_FINISHED) {
                navigationFinished = true;
                maybeRequestPostMessageChannel();
            }
        }

        @Override
        public void onMessageChannelReady(Bundle extras) {
            channelReady = true;
            if (pendingFile != null) {
                mainHandler.removeCallbacks(fallbackTransferRunnable);
                mainHandler.postDelayed(fallbackTransferRunnable, FALLBACK_TRANSFER_DELAY_MS);
            }
        }

        @Override
        public void onPostMessage(String message, Bundle extras) {
            if ("folio_ready".equals(message)) {
                if (pendingFile != null) {
                    mainHandler.removeCallbacks(fallbackTransferRunnable);
                    startPendingFileTransfer();
                }
            } else if (message != null && message.startsWith("folio_received:")) {
                String ackId = message.substring("folio_received:".length()).trim();
                PendingFile current = pendingFile;
                if (current != null && current.id.equals(ackId)) {
                    pendingFile = null;
                    mainHandler.removeCallbacks(fallbackTransferRunnable);
                }
            }
        }
    };

    private final CustomTabsServiceConnection serviceConnection = new CustomTabsServiceConnection() {
        @Override
        public void onCustomTabsServiceConnected(ComponentName name, CustomTabsClient client) {
            client.warmup(0L);
            session = client.newSession(customTabsCallback);
            if (session != null) {
                session.validateRelationship(
                        CustomTabsService.RELATION_USE_AS_ORIGIN,
                        originUri,
                        null
                );
            }
            launchCurrentTarget();
        }

        @Override
        public void onServiceDisconnected(ComponentName name) {
            session = null;
        }
    };

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        originUri = Uri.parse("https://" + BuildConfig.FOLIO_APP_HOST);
        capturePendingFileFromIntent(getIntent());

        TwaProviderPicker.Action action = TwaProviderPicker.pickProvider(getPackageManager());
        providerPackage = action != null ? action.provider : null;

        if (providerPackage == null || providerPackage.isEmpty()) {
            Intent fallback = new Intent(Intent.ACTION_VIEW, Uri.parse("https://" + BuildConfig.FOLIO_APP_HOST + "/"));
            startActivity(fallback);
            finish();
            return;
        }

        serviceBound = CustomTabsClient.bindCustomTabsService(this, providerPackage, serviceConnection);
        if (!serviceBound) {
            launchCurrentTarget();
        }
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        mainHandler.removeCallbacks(fallbackTransferRunnable);

        capturePendingFileFromIntent(intent);
        navigationFinished = false;
        channelRequested = false;
        channelReady = false;
        synchronized (transferLock) {
            fileTransferStarted = false;
        }
        twaLaunched = false;

        if (session != null) {
            launchCurrentTarget();
        } else if (!serviceBound && providerPackage != null && !providerPackage.isEmpty()) {
            serviceBound = CustomTabsClient.bindCustomTabsService(this, providerPackage, serviceConnection);
        }
    }

    @Override
    protected void onRestart() {
        super.onRestart();
        if (twaLaunched) {
            finish();
        }
    }

    @Override
    protected void onDestroy() {
        mainHandler.removeCallbacks(fallbackTransferRunnable);
        if (serviceBound) {
            try {
                unbindService(serviceConnection);
            } catch (Exception ignored) {
                // ignore if already unbound
            }
            serviceBound = false;
        }
        session = null;
        super.onDestroy();
    }

    private void capturePendingFileFromIntent(Intent intent) {
        Uri incomingUri = extractDocumentUri(intent);
        if (incomingUri == null) {
            pendingFile = null;
            return;
        }
        String mimeType = resolveMimeType(intent, incomingUri);
        File cachedFile = copyUriToSharedCache(incomingUri, mimeType);
        if (cachedFile == null) {
            pendingFile = null;
            return;
        }
        String transferId = UUID.randomUUID().toString();
        pendingFile = new PendingFile(
                transferId,
                cachedFile,
                cachedFile.getName(),
                mimeType,
                cachedFile.length()
        );
    }

    private void launchCurrentTarget() {
        String baseUrl = "https://" + BuildConfig.FOLIO_APP_HOST + "/";
        Uri launchUri = pendingFile != null
                ? Uri.parse(baseUrl + "?android_open=1&t=" + System.currentTimeMillis())
                : Uri.parse(baseUrl);

        CustomTabColorSchemeParams colorParams = new CustomTabColorSchemeParams.Builder()
                .setToolbarColor(PAPER_COLOR)
                .setNavigationBarColor(PAPER_COLOR)
                .build();

        if (session != null) {
            TrustedWebActivityIntentBuilder builder = new TrustedWebActivityIntentBuilder(launchUri)
                    .setDefaultColorSchemeParams(colorParams);
            builder.build(session).launchTrustedWebActivity(MainActivity.this);
        } else {
            CustomTabsIntent customTabsIntent = new CustomTabsIntent.Builder()
                    .setDefaultColorSchemeParams(colorParams)
                    .build();
            customTabsIntent.launchUrl(MainActivity.this, launchUri);
        }
        twaLaunched = true;
    }

    private void maybeRequestPostMessageChannel() {
        if (session == null
                || pendingFile == null
                || !originValidated
                || !navigationFinished
                || channelRequested) {
            return;
        }
        channelRequested = true;
        try {
            session.requestPostMessageChannel(originUri, originUri, new Bundle());
        } catch (Exception ignored) {
            channelRequested = false;
        }
    }

    private void startPendingFileTransfer() {
        final PendingFile target = pendingFile;
        final CustomTabsSession activeSession = session;
        if (target == null || activeSession == null || !channelReady) {
            return;
        }
        synchronized (transferLock) {
            if (fileTransferStarted) {
                return;
            }
            fileTransferStarted = true;
        }

        new Thread(() -> sendFileInChunks(activeSession, target), "FolioFileBridge").start();
    }

    private void sendFileInChunks(CustomTabsSession activeSession, PendingFile target) {
        try {
            int totalChunks = (int) Math.max(1, (target.size + CHUNK_SIZE_BYTES - 1) / CHUNK_SIZE_BYTES);

            JSONObject startMsg = new JSONObject();
            startMsg.put("type", "folio_file_start");
            startMsg.put("id", target.id);
            startMsg.put("name", target.name);
            startMsg.put("mime", target.mimeType);
            startMsg.put("size", target.size);
            startMsg.put("totalChunks", totalChunks);
            if (!postWithRetry(activeSession, startMsg.toString())) {
                return;
            }

            byte[] buffer = new byte[CHUNK_SIZE_BYTES];
            int chunkIndex = 0;
            try (InputStream in = new FileInputStream(target.file)) {
                int read;
                while ((read = in.read(buffer)) != -1) {
                    String encoded = Base64.encodeToString(buffer, 0, read, Base64.NO_WRAP);
                    JSONObject chunkMsg = new JSONObject();
                    chunkMsg.put("type", "folio_file_chunk");
                    chunkMsg.put("id", target.id);
                    chunkMsg.put("index", chunkIndex);
                    chunkMsg.put("data", encoded);
                    if (!postWithRetry(activeSession, chunkMsg.toString())) {
                        return;
                    }
                    chunkIndex++;
                }
            }

            if (chunkIndex == 0) {
                JSONObject emptyChunk = new JSONObject();
                emptyChunk.put("type", "folio_file_chunk");
                emptyChunk.put("id", target.id);
                emptyChunk.put("index", 0);
                emptyChunk.put("data", "");
                if (!postWithRetry(activeSession, emptyChunk.toString())) {
                    return;
                }
            }

            JSONObject endMsg = new JSONObject();
            endMsg.put("type", "folio_file_end");
            endMsg.put("id", target.id);
            postWithRetry(activeSession, endMsg.toString());
        } catch (Exception ignored) {
            // Transfer interrupted or file unreadable
        }
    }

    private boolean postWithRetry(CustomTabsSession activeSession, String payload) {
        for (int attempt = 0; attempt < 40; attempt++) {
            int result = activeSession.postMessage(payload, null);
            if (result == CustomTabsService.RESULT_SUCCESS) {
                return true;
            }
            if (result == CustomTabsService.RESULT_FAILURE_DISALLOWED) {
                return false;
            }
            try {
                Thread.sleep(60L);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                return false;
            }
        }
        return false;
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
        String mime = resolver.getType(uri);
        if (mime == null || mime.isEmpty()) {
            mime = intent.getType();
        }
        if (mime == null || mime.isEmpty()) {
            String ext = MimeTypeMap.getFileExtensionFromUrl(uri.toString());
            if (ext != null && !ext.isEmpty()) {
                mime = MimeTypeMap.getSingleton().getMimeTypeFromExtension(ext.toLowerCase(Locale.ROOT));
            }
        }
        return mime != null ? mime : "application/pdf";
    }

    private File copyUriToSharedCache(Uri uri, String mimeType) {
        File sharedDir = new File(getCacheDir(), "shared");
        if (!sharedDir.exists() && !sharedDir.mkdirs()) {
            return null;
        }
        cleanupOldFiles(sharedDir);

        String fileName = sanitizeFileName(queryDisplayName(uri), mimeType);
        File targetFile = new File(sharedDir, fileName);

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
                && !lower.endsWith(".epub")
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
        if (lower.contains("epub")) return ".epub";
        if (lower.contains("xml")) return ".xml";
        if (lower.contains("wordprocessingml")) return ".docx";
        if (lower.contains("spreadsheetml")) return ".xlsx";
        if (lower.contains("ms-excel")) return ".xls";
        if (lower.contains("csv")) return ".csv";
        return ".pdf";
    }
}
