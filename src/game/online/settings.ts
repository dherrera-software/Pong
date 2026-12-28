import { DEFAULT_WS_PORT, NICKNAME_MAX, NICKNAME_MIN } from '../../../shared/online-protocol';

export interface OnlineSettings {
    nickname: string;
    serverUrl: string;
}

const STORAGE_KEY = 'pong.online-settings.v1';
const PROD_DEFAULT_WS_URL = 'wss://pong-online-server.dherrera200106.workers.dev';

function isLocalOrLanHost(hostname: string): boolean {
    const h = hostname.trim().toLowerCase();
    if (!h || h === 'localhost' || h === '127.0.0.1' || h === '::1' || h === '[::1]') return true;
    if (h.endsWith('.local')) return true;
    if (/^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(h)) return true;
    if (/^192\.168\.\d{1,3}\.\d{1,3}$/.test(h)) return true;
    if (/^172\.(1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3}$/.test(h)) return true;
    return false;
}

export function getDefaultServerUrl(): string {
    const envUrl = (import.meta.env.VITE_WS_URL as string | undefined)?.trim();
    if (envUrl && isValidWsUrl(envUrl)) {
        return envUrl;
    }

    if (typeof window === 'undefined') {
        return `ws://localhost:${DEFAULT_WS_PORT}`;
    }

    const host = window.location.hostname || 'localhost';
    if (!isLocalOrLanHost(host)) {
        return PROD_DEFAULT_WS_URL;
    }

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${protocol}//${host}:${DEFAULT_WS_PORT}`;
}

export function sanitizeNickname(raw: unknown): string {
    if (typeof raw !== 'string') return '';
    return raw.replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim().slice(0, NICKNAME_MAX);
}

export function isValidNickname(value: string): boolean {
    const clean = sanitizeNickname(value);
    return clean.length >= NICKNAME_MIN && clean.length <= NICKNAME_MAX;
}

export function isValidWsUrl(raw: string): boolean {
    try {
        const parsed = new URL(raw.trim());
        return parsed.protocol === 'ws:' || parsed.protocol === 'wss:';
    } catch {
        return false;
    }
}

function isStaleStaticHostWsUrl(url: string): boolean {
    try {
        const parsed = new URL(url.trim());
        return parsed.port === String(DEFAULT_WS_PORT) && !isLocalOrLanHost(parsed.hostname);
    } catch {
        return false;
    }
}

export function loadOnlineSettings(): OnlineSettings {
    const fallback: OnlineSettings = {
        nickname: '',
        serverUrl: getDefaultServerUrl(),
    };

    try {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        if (!raw) return fallback;
        const parsed = JSON.parse(raw) as Partial<OnlineSettings>;
        const nickname = sanitizeNickname(parsed.nickname);
        const savedUrl = typeof parsed.serverUrl === 'string' ? parsed.serverUrl.trim() : '';
        const serverUrl = savedUrl && isValidWsUrl(savedUrl) && !isStaleStaticHostWsUrl(savedUrl)
            ? savedUrl
            : fallback.serverUrl;
        return { nickname, serverUrl };
    } catch {
        return fallback;
    }
}

export function saveOnlineSettings(settings: OnlineSettings): void {
    try {
        window.localStorage.setItem(
            STORAGE_KEY,
            JSON.stringify({
                nickname: sanitizeNickname(settings.nickname),
                serverUrl: isValidWsUrl(settings.serverUrl) ? settings.serverUrl.trim() : getDefaultServerUrl(),
            })
        );
    } catch {
        // Ignorar si localStorage no está disponible.
    }
}
