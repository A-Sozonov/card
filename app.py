from __future__ import annotations

import os
import secrets
from datetime import datetime, timedelta
from urllib.parse import urljoin

from flask import Flask, abort, flash, redirect, render_template, request, session, url_for
from werkzeug.middleware.proxy_fix import ProxyFix

try:
    from dotenv import load_dotenv
    load_dotenv()
except ImportError:  # python-dotenv не обязателен, переменные можно задать в окружении
    pass

import oauth as oa

app = Flask(__name__)
app.wsgi_app = ProxyFix(app.wsgi_app, x_for=1, x_proto=1, x_host=1)

app.config.update(
    SECRET_KEY=os.getenv("SECRET_KEY") or secrets.token_hex(32),
    SESSION_COOKIE_HTTPONLY=True,
    SESSION_COOKIE_SAMESITE="Lax",
    SESSION_COOKIE_SECURE=os.getenv("COOKIE_SECURE", "0") == "1",
    PERMANENT_SESSION_LIFETIME=timedelta(days=14),
    DEMO_LOGIN=os.getenv("DEMO_LOGIN", "0") == "1",
    PUBLIC_BASE_URL=(os.getenv("PUBLIC_BASE_URL") or "").rstrip("/"),
)

if not os.getenv("SECRET_KEY"):
    app.logger.warning("SECRET_KEY не задан — сессии сбросятся при перезапуске. Задайте его в .env")


@app.context_processor
def inject_globals():
    user = session.get("user")
    return {
        "magic_user": user,
        "magic_on": bool(user),
        "current_year": datetime.now().year,
        "demo_login": app.config["DEMO_LOGIN"],
        "providers": [
            {"key": key, "title": meta["title"], "full": meta["full"], "ready": oa.is_configured(key)}
            for key, meta in oa.PROVIDERS.items()
        ],
    }


def redirect_uri(provider: str) -> str:
    """Абсолютный callback-URL: за прокси берётся из PUBLIC_BASE_URL или X-Forwarded-*."""
    path = url_for("auth_callback", provider=provider)
    base = app.config["PUBLIC_BASE_URL"]
    if base:
        return urljoin(base + "/", path.lstrip("/"))
    return url_for("auth_callback", provider=provider, _external=True)


@app.get("/")
def index():
    return render_template("index.html")


@app.get("/magic")
def magic():
    celebrate = bool(session.pop("celebrate", False))  # конфетти — один раз после входа
    return render_template("magic.html", celebrate=celebrate)


@app.get("/auth/<provider>")
def auth_start(provider):
    if provider not in oa.PROVIDERS:
        abort(404)
    try:
        flow = oa.start_auth(provider, redirect_uri(provider))
    except oa.OAuthError as exc:
        flash(str(exc), "error")
        return redirect(url_for("magic"))
    session["oauth"] = {"provider": provider, "state": flow["state"], "verifier": flow["verifier"]}
    return redirect(flow["url"])


@app.route("/auth/<provider>/callback", methods=["GET", "POST"])
def auth_callback(provider):
    flow = session.pop("oauth", None)
    args = request.values

    if args.get("error"):
        flash(f"Авторизация отменена: {args.get('error_description') or args['error']}", "error")
        return redirect(url_for("magic"))

    if (
        not flow
        or flow.get("provider") != provider
        or not args.get("state")
        or not secrets.compare_digest(str(args["state"]), str(flow.get("state", "")))
    ):
        flash("Сессия авторизации устарела или не совпала. Попробуйте войти ещё раз.", "error")
        return redirect(url_for("magic"))

    code = args.get("code")
    if not code:
        flash("Провайдер не прислал код авторизации.", "error")
        return redirect(url_for("magic"))

    try:
        profile = oa.complete_auth(
            provider=provider,
            code=code,
            redirect_uri=redirect_uri(provider),
            verifier=flow.get("verifier"),
            state=flow["state"],
            device_id=args.get("device_id"),
        )
    except oa.OAuthError as exc:
        flash(str(exc), "error")
        return redirect(url_for("magic"))

    session.clear()
    session.permanent = True
    session["user"] = profile
    session["celebrate"] = True
    return redirect(url_for("magic"))


@app.post("/auth/demo")
def auth_demo():
    """Локальная проверка «магии» без регистрации OAuth-приложений (DEMO_LOGIN=1)."""
    if not app.config["DEMO_LOGIN"]:
        abort(404)
    session.clear()
    session.permanent = True
    session["user"] = {
        "provider": "demo", "provider_title": "Демо-режим", "uid": "0",
        "name": "Гость", "avatar": "", "url": "",
    }
    session["celebrate"] = True
    return redirect(url_for("magic"))


@app.post("/logout")
def logout():
    session.clear()
    flash("Магия выключена — сайт снова чёрно-белый.", "ok")
    return redirect(url_for("magic"))


@app.get("/healthz")
def healthz():
    return {"status": "ok", "magic": bool(session.get("user"))}


@app.errorhandler(404)
def not_found(_):
    return render_template("error.html", code="404",
                           message="Такой страницы нет. Есть главная и /magic."), 404


@app.errorhandler(500)
def server_error(_):
    return render_template("error.html", code="500",
                           message="Что-то сломалось на сервере. Уже чиню."), 500


if __name__ == "__main__":
    app.run(
        host="127.0.0.1",
        port=int(os.getenv("PORT", "5000")),
        debug=os.getenv("FLASK_DEBUG", "0") == "1",
    )
