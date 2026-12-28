package io.github.malek2022hamed.lifeos;

import android.accounts.Account;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.gms.auth.api.identity.AuthorizationClient;
import com.google.android.gms.auth.api.identity.AuthorizationRequest;
import com.google.android.gms.auth.api.identity.ClearTokenRequest;
import com.google.android.gms.auth.api.identity.Identity;
import com.google.android.gms.common.api.ApiException;
import com.google.android.gms.common.api.CommonStatusCodes;
import com.google.android.gms.common.api.Scope;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONException;

/**
 * A fresh Google access token with no window, for the account that already said yes (the first time
 * goes through the sign-in plugin). Play services renews it for as long as the permission stands, so
 * sync never has to ask again. "needs-tap": the person has to say yes again.
 */
@CapacitorPlugin(name = "GoogleToken")
public class GoogleTokenPlugin extends Plugin {

    @PluginMethod
    public void get(PluginCall call) {
        String email = call.getString("email", "");
        String stale = call.getString("stale");
        List<Scope> scopes = new ArrayList<>();
        try {
            for (Object s : call.getArray("scopes", new JSArray()).toList()) scopes.add(new Scope(String.valueOf(s)));
        } catch (JSONException e) {
            call.reject("bad scopes");
            return;
        }
        if (email.isEmpty() || scopes.isEmpty()) {
            call.reject("needs-tap");
            return;
        }
        AuthorizationClient client = Identity.getAuthorizationClient(getContext());
        AuthorizationRequest request = AuthorizationRequest.builder()
            .setRequestedScopes(scopes)
            .setAccount(new Account(email, "com.google"))
            .build();
        if (stale == null || stale.isEmpty()) ask(client, request, call);
        // a token that Google refused must leave Play services' memory first, or it comes back
        else client.clearToken(ClearTokenRequest.builder().setToken(stale).build()).addOnCompleteListener(t -> ask(client, request, call));
    }

    private void ask(AuthorizationClient client, AuthorizationRequest request, PluginCall call) {
        client
            .authorize(request)
            .addOnSuccessListener(r -> {
                if (r.hasResolution() || r.getAccessToken() == null) {
                    call.reject("needs-tap");
                    return;
                }
                JSObject out = new JSObject();
                out.put("token", r.getAccessToken());
                call.resolve(out);
            })
            .addOnFailureListener(e -> {
                int code = e instanceof ApiException ? ((ApiException) e).getStatusCode() : 0;
                boolean net = code == CommonStatusCodes.NETWORK_ERROR || code == CommonStatusCodes.TIMEOUT;
                call.reject(net ? "offline" : "needs-tap");
            });
    }
}
