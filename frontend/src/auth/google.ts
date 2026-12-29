// Google Identity Services: load the script once and render its button.

interface GoogleId {
  initialize(config: {
    client_id: string;
    callback: (response: { credential: string }) => void;
  }): void;
  renderButton(parent: HTMLElement, options: Record<string, string | number>): void;
}

declare global {
  interface Window {
    google?: { accounts?: { id?: GoogleId } };
  }
}

const SCRIPT_URL = 'https://accounts.google.com/gsi/client';

let loading: Promise<GoogleId> | null = null;
let initialized = false;
let onCredential: (credential: string) => void = () => {};

function load(): Promise<GoogleId> {
  loading ??= new Promise<GoogleId>((resolve, reject) => {
    const script = document.createElement('script');
    const fail = () => {
      loading = null; // allow a retry
      script.remove();
      reject(new Error('Could not load Google sign-in.'));
    };
    script.src = SCRIPT_URL;
    script.async = true;
    script.onload = () => {
      const id = window.google?.accounts?.id;
      if (id) resolve(id);
      else fail();
    };
    script.onerror = fail;
    document.head.appendChild(script);
  });
  return loading;
}

export async function renderGoogleButton(
  parent: HTMLElement,
  clientId: string,
  handler: (credential: string) => void,
): Promise<void> {
  const google = await load();
  onCredential = handler;
  if (!initialized) {
    google.initialize({
      client_id: clientId,
      callback: (response) => onCredential(response.credential),
    });
    initialized = true;
  }
  parent.replaceChildren();
  google.renderButton(parent, {
    theme: 'outline',
    size: 'large',
    text: 'signin_with',
    width: Math.max(200, Math.min(400, parent.clientWidth)),
  });
}
