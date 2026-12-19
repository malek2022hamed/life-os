package io.github.malek2022hamed.lifeos;

import android.content.ComponentName;
import android.content.Context;
import android.content.pm.PackageManager;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.Arrays;
import java.util.List;

/**
 * The Home Screen icon follows the logo picked in Settings: each logo is a launcher alias of
 * MainActivity (AndroidManifest.xml), and exactly one is enabled. The switch happens when the app
 * goes to the background, so the launcher refreshing its icons can't interrupt what you're doing.
 */
@CapacitorPlugin(name = "AppIcon")
public class AppIconPlugin extends Plugin {
    static final List<String> LOGOS = Arrays.asList(
        "eclipse", "orbit", "monogram", "violet", "portal", "atom",
        "compass", "ringed", "crescent", "binary", "horizon", "wordmark");
    static final String DEFAULT = "orbit";

    private String pending = null;

    private ComponentName alias(String logo) {
        Context c = getContext();
        String pkg = c.getPackageName();
        return new ComponentName(pkg, "io.github.malek2022hamed.lifeos.Logo" + Character.toUpperCase(logo.charAt(0)) + logo.substring(1));
    }

    /** The logo whose alias is on now. */
    private String current() {
        PackageManager pm = getContext().getPackageManager();
        for (String logo : LOGOS) {
            int s = pm.getComponentEnabledSetting(alias(logo));
            boolean on = s == PackageManager.COMPONENT_ENABLED_STATE_ENABLED
                || (s == PackageManager.COMPONENT_ENABLED_STATE_DEFAULT && logo.equals(DEFAULT));
            if (on) return logo;
        }
        return DEFAULT;
    }

    @PluginMethod
    public void get(PluginCall call) {
        JSObject r = new JSObject();
        r.put("id", pending != null ? pending : current());
        call.resolve(r);
    }

    @PluginMethod
    public void set(PluginCall call) {
        String id = call.getString("id");
        if (id == null || !LOGOS.contains(id)) {
            call.reject("unknown logo");
            return;
        }
        pending = id.equals(current()) ? null : id;
        call.resolve();
    }

    @Override
    protected void handleOnStop() {
        super.handleOnStop();
        apply();
    }

    private void apply() {
        if (pending == null) return;
        String id = pending;
        pending = null;
        PackageManager pm = getContext().getPackageManager();
        // the new entry first, then the others off, so there's always one to open the app with
        pm.setComponentEnabledSetting(alias(id), PackageManager.COMPONENT_ENABLED_STATE_ENABLED, PackageManager.DONT_KILL_APP);
        for (String logo : LOGOS) {
            if (logo.equals(id)) continue;
            pm.setComponentEnabledSetting(alias(logo), PackageManager.COMPONENT_ENABLED_STATE_DISABLED, PackageManager.DONT_KILL_APP);
        }
    }
}
