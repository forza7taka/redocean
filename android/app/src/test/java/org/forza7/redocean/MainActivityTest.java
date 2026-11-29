package org.forza7.redocean;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;
import static org.robolectric.Shadows.shadowOf;

import android.app.Application;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageInfo;
import android.content.pm.ResolveInfo;
import java.util.List;
import android.net.Uri;
import android.webkit.WebView;
import androidx.test.core.app.ApplicationProvider;
import com.getcapacitor.Bridge;
import org.junit.After;
import org.junit.Before;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.android.controller.ActivityController;
import org.robolectric.annotation.Config;
import org.robolectric.shadows.ShadowWebView;

/**
 * Android アプリ版 (Capacitor) の起動と、読み込み先・外部リンク・バックアップの設定を確かめる (#136)。
 * Robolectric で JVM 上で動かす (エミュレータは不要)。WebView の描画と JavaScript の実行は確かめられない。
 */
@RunWith(RobolectricTestRunner.class)
@Config(shadows = { ShadowServiceWorkerController.class })
public class MainActivityTest {

    private ActivityController<MainActivity> controller;
    private Bridge bridge;

    @Before
    public void setUp() {
        // 端末の WebView (Chrome) の版。Capacitor は起動時に最低限の版か確かめる
        PackageInfo webViewPackage = new PackageInfo();
        webViewPackage.packageName = "com.google.android.webview";
        webViewPackage.versionName = "140.0.0.0";
        ShadowWebView.setCurrentWebViewPackage(webViewPackage);
        // Browser プラグインは起動時に Chrome の Custom Tabs に接続する。テストでは接続先がないため、接続できない扱いにする
        Application app0 = ApplicationProvider.getApplicationContext();
        shadowOf(app0).declareActionUnbindable("android.support.customtabs.action.CustomTabsService");

        controller = Robolectric.buildActivity(MainActivity.class).setup();
        bridge = controller.get().getBridge();
        // 起動時に始まったもの (あれば) を読み捨てる
        Application app = ApplicationProvider.getApplicationContext();
        while (shadowOf(app).getNextStartedActivity() != null) {}
    }

    @After
    public void tearDown() {
        if (controller != null) controller.pause().stop().destroy();
    }

    @Test
    public void アプリに同梱した画面を_https_localhost_から読み込む() {
        assertNotNull(bridge);
        assertEquals("https://localhost", bridge.getAppUrl().replaceAll("/$", ""));
        WebView webView = bridge.getWebView();
        String loaded = shadowOf(webView).getLastLoadedUrl();
        assertNotNull(loaded);
        assertTrue(loaded, loaded.startsWith("https://localhost"));
    }

    @Test
    public void 外部のページを読み込む設定を使わない() {
        // server.url (外部のページをアプリとして開く) と allowNavigation (外部のページにネイティブの機能を出す) がない
        assertNull(bridge.getServerUrl());
        String[] allow = bridge.getConfig().getAllowNavigation();
        assertTrue(allow == null || allow.length == 0);
        // http:// の読み込みを許さない
        assertFalse(bridge.getConfig().isMixedContentAllowed());
    }

    @Test
    public void アプリ内の画面への移動はアプリの中で開く() {
        assertFalse(bridge.launchIntent(Uri.parse("https://localhost/home")));
        assertFalse(bridge.launchIntent(Uri.parse("https://localhost/profile/bsky.app")));
        assertNull(nextStartedActivity());
    }

    @Test
    public void 外部のリンクは外部のアプリ_ブラウザ_で開き_アプリ内には読み込まない() {
        for (String url : new String[] { "https://bsky.app/profile/bsky.app", "https://example.com/", "http://example.com/" }) {
            assertTrue(url, bridge.launchIntent(Uri.parse(url)));
            Intent intent = nextStartedActivity();
            assertNotNull(url, intent);
            assertEquals(Intent.ACTION_VIEW, intent.getAction());
            assertEquals(url, intent.getDataString());
        }
    }

    @Test
    public void 同じホスト名でも_http_はアプリ内に読み込まない() {
        assertTrue(bridge.launchIntent(Uri.parse("http://localhost/home")));
    }

    @Test
    public void ログイン情報を含むためバックアップを許さない() {
        ApplicationInfo info = controller.get().getApplicationInfo();
        assertEquals(0, info.flags & ApplicationInfo.FLAG_ALLOW_BACKUP);
    }

    private Intent nextStartedActivity() {
        Application app = ApplicationProvider.getApplicationContext();
        return shadowOf(app).getNextStartedActivity();
    }

    @Test
    public void OAuthの戻り先の独自スキームはこのアプリが受け取る_137() {
        Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse("org.forza7.redocean:/callback#state=s&code=c"));
        intent.addCategory(Intent.CATEGORY_BROWSABLE);
        List<ResolveInfo> found = controller.get().getPackageManager().queryIntentActivities(intent, 0);
        assertEquals(1, found.size());
        assertEquals(MainActivity.class.getName(), found.get(0).activityInfo.name);
    }

    @Test
    public void 通知のプラグインが組み込まれている_138() {
        assertNotNull(bridge.getPlugin("LocalNotifications"));
        assertNotNull(bridge.getPlugin("App"));
        assertNotNull(bridge.getPlugin("Browser"));
    }
}
