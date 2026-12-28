import { DEFAULT_WS_PORT, NICKNAME_MAX, NICKNAME_MIN } from '../../../shared/online-protocol';

export interface OnlineSettings {
    nickname: string;
    serverUrl: string;
}

const STORAGE_KEY = 'pong.online-settings.v1';

export function getDefaultServerUrl(): string {
    const envUrl = (import.meta.env.VITE_WS_URL as string | undefined)?.trim();
    if (envUrl && isValidWsUrl(envUrl)) {
        return envUrl;
    }

    if (typeof window === 'undefined') {
        return `ws://localhost:${DEFAULT_WS_PORT}`;
    }

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const host = window.location.hostname || 'localhost';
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
        const serverUrl = typeof parsed.serverUrl === 'string' && isValidWsUrl(parsed.serverUrl)
            ? parsed.serverUrl.trim()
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
