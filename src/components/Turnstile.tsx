import Script from "next/script";

/** Captcha invisível quando NEXT_PUBLIC_TURNSTILE_SITEKEY está configurada; senão, não renderiza nada. */
export default function Turnstile() {
  const key = process.env.NEXT_PUBLIC_TURNSTILE_SITEKEY;
  if (!key) return null;
  return (
    <>
      <Script src="https://challenges.cloudflare.com/turnstile/v0/api.js" strategy="afterInteractive" />
      <div className="cf-turnstile" data-sitekey={key} style={{ marginTop: 12 }} />
    </>
  );
}
