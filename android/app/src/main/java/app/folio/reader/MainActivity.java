package app.folio.reader;

import android.app.Activity;
import android.content.ContentResolver;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.OpenableColumns;
import android.webkit.MimeTypeMap;

import androidx.browser.customtabs.CustomTabColorSchemeParams;
import androidx.browser.trusted.TrustedWebActivityIntentBuilder;
import androidx.browser.trusted.sharing.ShareData;
import androidx.browser.trusted.sharing.ShareTarget;
import androidx.core.content.FileProvider;

import com.google.androidbrowserhelper.trusted.TwaLauncher;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;
import java.util.Locale;

public class MainActivity extends Activity {

    private static final int PAPER_COLOR = 0xFFE7DEC9;
    private static final long MAX_CACHE_AGE_MS = 60L * 60L * 1000L;

    private static final List<String> ACCEPTED_TYPES = Arrays.asList(
            "application/pdf",
            ".pdf",
            "application/xml",
            "text/xml",
            ".xml",
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            ".docx",
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            ".xlsx",
            "application/vnd.ms-excel",
            ".xls",
            "text/csv",
            ".csv"
    );

    private TwaLauncher twaLauncher;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        twaLauncher = new TwaLauncher(this);
        handleIntent(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleIntent(intent);
    }

    @Override
    protected void onDestroy() {
        if (twaLauncher != null) {
            twaLauncher.destroy();
            twaLauncher = null;
        }
        super.onDestroy();
    }

    private void handleIntent(Intent intent) {
        String baseUrl = "https://" + BuildConfig.FOLIO_APP_HOST + "/";
        Uri launchUri = Uri.parse(baseUrl);

        CustomTabColorSchemeParams colorParams = new CustomTabColorSchemeParams.Builder()
                .setToolbarColor(PAPER_COLOR)
                .setNavigationBarColor(PAPER_COLOR)
                .build();

        TrustedWebActivityIntentBuilder builder = new TrustedWebActivityIntentBuilder(launchUri)
                .setDefaultColorSchemeParams(colorParams);

        Uri incomingUri = extractDocumentUri(intent);
        if (incomingUri != null) {
            String mimeType = resolveMimeType(intent, incomingUri);
            File cachedFile = copyUriToSharedCache(incomingUri, mimeType);
            if (cachedFile != null) {
                Uri shareUri = FileProvider.getUriForFile(
                        this,
                        BuildConfig.APPLICATION_ID + ".fileprovider",
                        cachedFile
                );

                String providerPkg = twaLauncher != null ? twaLauncher.getProviderPackage() : null;
                if (providerPkg != null && !providerPkg.isEmpty()) {
                    grantUriPermission(providerPkg, shareUri, Intent.FLAG_GRANT_READ_URI_PERMISSION);
                }

                ShareTarget.FileFormField fileField =
                        new ShareTarget.FileFormField("documents", ACCEPTED_TYPES);
                ShareTarget.Params params = new ShareTarget.Params(
                        "title",
                        "text",
                        Collections.singletonList(fileField)
                );
                ShareTarget shareTarget = new ShareTarget(
                        "https://" + BuildConfig.FOLIO_APP_HOST + "/share-target",
                        ShareTarget.METHOD_POST,
                        ShareTarget.ENCODING_TYPE_MULTIPART,
                        params
                );
                ShareData shareData = new ShareData(
                        cachedFile.getName(),
                        null,
                        Collections.singletonList(shareUri)
                );
                builder.setShareParams(shareTarget, shareData);
            }
        }

        if (twaLauncher != null) {
            twaLauncher.launch(
                    builder,
                    null,
                    null,
                    this::finish,
                    TwaLauncher.DEFAULT_FALLBACK_STRATEGY
            );
        } else {
            finish();
        }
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
