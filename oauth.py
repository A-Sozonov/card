from __future__ import annotations

import os
import secrets
from urllib.parse import urlencode

import requests

TIMEOUT = 12

YANDEX_AUTHORIZE = "https://oauth.yandex.ru/authorize"
YANDEX_TOKEN = "https://oauth.yandex.ru/token"
YANDEX_INFO = "https://login.yandex.ru/info"

PROVIDERS = {
    "yandex": {"title": "Яндекс", "full": "Яндекс ID"},
}


class OAuthError(Exception):
    """Ошибка, текст которой можно показать пользователю."""


def _env(name: str) -> str:
    return (os.getenv(name) or "").strip()


def is_configured(provider: str) -> bool:
    if provider == "yandex":
        return bool(_env("YANDEX_CLIENT_ID") and _env("YANDEX_CLIENT_SECRET"))
    return False

def _proxies() -> dict | None:
    if os.getenv("PYTHONANYWHERE_DOMAIN"):
        proxy = os.getenv("PA_PROXY", "http://proxy.server:3128")
        return {"http": proxy, "https": proxy}
    return None

def _parse(response: requests.Response) -> dict:
    try:
        data = response.json()
    except ValueError:
        raise OAuthError(f"Провайдер вернул непонятный ответ (HTTP {response.status_code}).")
    if response.status_code >= 400 or data.get("error"):
        detail = data.get("error_description") or data.get("error") or f"HTTP {response.status_code}"
        raise OAuthError(f"Провайдер отклонил запрос: {detail}")
    return data


def _post(url: str, data: dict) -> dict:
    try:
        response = requests.post(
            url, data=data, timeout=TIMEOUT,
            headers={"Accept": "application/json"},
            proxies=_proxies(),
        )
    except requests.RequestException as exc:
        raise OAuthError("Провайдер не ответил. Проверьте сеть и попробуйте ещё раз.") from exc
    return _parse(response)


def _get(url: str, params: dict, headers: dict) -> dict:
    try:
        response = requests.get(
            url, params=params, headers=headers, timeout=TIMEOUT,
            proxies=_proxies(),
        )
    except requests.RequestException as exc:
        raise OAuthError("Провайдер не ответил. Проверьте сеть и попробуйте ещё раз.") from exc
    return _parse(response)


#-------------------------------------------------------------Яндекс ID------
def _yandex_start(redirect_uri: str, state: str) -> dict:
    params = {
        "response_type": "code",
        "client_id": _env("YANDEX_CLIENT_ID"),
        "redirect_uri": redirect_uri,
        "state": state,
        "scope": "login:info login:avatar",
    }
    return {"url": f"{YANDEX_AUTHORIZE}?{urlencode(params)}", "state": state, "verifier": None}


def _yandex_profile(code, redirect_uri) -> dict:
    token = _post(YANDEX_TOKEN, {
        "grant_type": "authorization_code",
        "code": code,
        "client_id": _env("YANDEX_CLIENT_ID"),
        "client_secret": _env("YANDEX_CLIENT_SECRET"),
    })
    access = token.get("access_token")
    if not access:
        raise OAuthError("Яндекс ID не выдал access_token.")

    info = _get(YANDEX_INFO, {"format": "json"}, {"Authorization": f"OAuth {access}"})
    avatar_id = info.get("default_avatar_id")
    avatar = ""
    if avatar_id and not info.get("is_avatar_empty"):
        avatar = f"https://avatars.yandex.net/get-yapic/{avatar_id}/islands-200"
    return {
        "provider": "yandex",
        "provider_title": "Яндекс",
        "uid": str(info.get("id") or ""),
        "name": info.get("real_name") or info.get("display_name") or info.get("login") or "Пользователь Яндекса",
        "avatar": avatar,
        "url": "",
    }


#---------------------------------------------------------------публичное----
def start_auth(provider: str, redirect_uri: str) -> dict:
    if provider not in PROVIDERS:
        raise OAuthError("Неизвестный провайдер авторизации.")
    if not is_configured(provider):
        raise OAuthError(
            f"{PROVIDERS[provider]['full']} не настроен: заполните переменные окружения в .env "
            f"(см. .env.example)."
        )
    state = secrets.token_urlsafe(24)
    return _yandex_start(redirect_uri, state)


def complete_auth(provider, code, redirect_uri, verifier=None, state="", device_id=None) -> dict:
    if provider == "yandex":
        return _yandex_profile(code, redirect_uri)
    raise OAuthError("Неизвестный провайдер авторизации.")
