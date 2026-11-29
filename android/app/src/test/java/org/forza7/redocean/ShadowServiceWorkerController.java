package org.forza7.redocean;

import android.webkit.ServiceWorkerClient;
import android.webkit.ServiceWorkerController;
import android.webkit.ServiceWorkerWebSettings;
import org.robolectric.annotation.Implementation;
import org.robolectric.annotation.Implements;

/**
 * Robolectric には ServiceWorkerController の代役がないため、Capacitor の起動処理が使う分だけ用意する。
 * (アプリ版は Service Worker を使わないが、Capacitor は起動時に必ず呼ぶ)
 */
@Implements(ServiceWorkerController.class)
public class ShadowServiceWorkerController {

    private static final ServiceWorkerController INSTANCE = new ServiceWorkerController() {
        @Override
        public ServiceWorkerWebSettings getServiceWorkerWebSettings() {
            return null;
        }

        @Override
        public void setServiceWorkerClient(ServiceWorkerClient client) {}
    };

    @Implementation
    protected static ServiceWorkerController getInstance() {
        return INSTANCE;
    }
}
