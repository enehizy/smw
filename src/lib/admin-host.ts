// The admin can be opened on its own subdomain, admin.<website>. There its pages sit at the top
// (/insights, /team, /login…); everywhere else (localhost, the main domain, Netlify previews)
// the same pages answer under /admin. The routes themselves always live under /admin: the
// `reroute` hook maps the short addresses onto them.

const PREFIX = 'admin.';

/** This host is the admin subdomain. */
export const onAdminHost = (hostname: string) => hostname.startsWith(PREFIX);

/** An admin path written as '/admin/…', as it is addressed on this host. */
export function adminPath(path: string, hostname: string) {
	if (!onAdminHost(hostname)) return path;
	const rest = path.replace(/^\/admin(?=[/?#]|$)/, '');
	return rest.startsWith('/') ? rest : `/${rest}`;
}

/** The public website's origin: from the admin subdomain the main domain, elsewhere '' (same site). */
export function siteOrigin(url: Pick<URL, 'protocol' | 'host' | 'hostname'>) {
	return onAdminHost(url.hostname) ? `${url.protocol}//${url.host.slice(PREFIX.length)}` : '';
}

/** The host a passkey belongs to: the main domain, so passkeys work on it and on admin.<website>. */
export const passkeyDomain = (hostname: string) => (onAdminHost(hostname) ? hostname.slice(PREFIX.length) : hostname);
