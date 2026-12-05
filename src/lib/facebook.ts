// Facebook JS SDK, loaded once and only when someone clicks a "Connect with Facebook" button.
// Used by one-click WhatsApp (Embedded Signup) and one-click Meta Ads / Lead Ads (Facebook Login for Business).
declare global { interface Window { FB?: any; fbAsyncInit?: () => void } }

let sdk: Promise<any> | null = null;
let sdkAppId = '';
export function loadFacebookSdk(appId: string, version: string): Promise<any> {
  if (sdk && sdkAppId === appId) return sdk;
  sdkAppId = appId;
  sdk = new Promise((resolve, reject) => {
    const init = () => { window.FB.init({ appId, autoLogAppEvents: true, xfbml: false, version: version || 'v24.0' }); resolve(window.FB); };
    if (window.FB) return init();
    window.fbAsyncInit = init;
    const s = document.createElement('script');
    s.src = 'https://connect.facebook.net/en_US/sdk.js';
    s.async = true; s.defer = true; s.crossOrigin = 'anonymous';
    s.onerror = () => { sdk = null; reject(new Error('Could not load Facebook. Check your connection or ad-blocker.')); };
    document.body.appendChild(s);
  });
  return sdk;
}

/** Facebook Login (code flow): with a Login-for-Business configuration id, or with a plain permission list. */
export function facebookLoginCode(FB: any, opts: { configId?: string; scope?: string }): Promise<string> {
  return new Promise((resolve, reject) => {
    FB.login((response: any) => {
      if (response?.authResponse?.code) resolve(response.authResponse.code);
      else reject(new Error('The Facebook window was closed before finishing.'));
    }, opts.configId
      ? { config_id: opts.configId, response_type: 'code', override_default_response_type: true }
      : { scope: opts.scope, response_type: 'code', override_default_response_type: true, return_scopes: true });
  });
}
