# Постоянная подпись Android — СЫТО PRO

Для первой установки Family Beta на Samsung нужно использовать APK из workflow **SYTO signed Family Beta**, не обычный debug APK. При обновлении сохраняйте `applicationId app.sytopro.mobile`, тот же ключ и увеличивайте `versionCode`. Установка поверх прежнего APK с другой подписью невозможна. Подписанная сборка не означает, что физическое тестирование пройдено.

## Однократная настройка владельцем

Ключ создаётся на доверенном компьютере владельца, вне репозитория. Требуются JDK (keytool), GitHub CLI (gh) и OpenSSL. Команды ниже — для macOS/Linux или Bash на Windows. Не передавайте keystore и пароль через чат, задачи, исходный код или артефакты CI.

1. В настройках репозитория GitHub → Environments создайте `syto-signing`. Ограничьте deployment branches веткой `develop/final-product-rc`. При необходимости настройте обязательное подтверждение владельцем.
2. Войдите в GitHub CLI под владельцем репозитория (`gh auth login`). Создайте ключ **один раз**:

```bash
umask 077
mkdir -p "$HOME/.syto-signing"
chmod 700 "$HOME/.syto-signing"
KEY="$HOME/.syto-signing/syto.p12"
if [ -e "$KEY" ]; then
  echo "Key already exists. Reuse it; do not regenerate."
else
  keytool -genkeypair -storetype PKCS12 -keystore "$KEY" \
    -alias syto -keyalg RSA -keysize 3072 -validity 10000 \
    -dname "CN=SYTO PRO"
fi
```

Выберите надёжный уникальный пароль; PKCS12 использует один пароль для хранилища и ключа. Сделайте защищённую резервную копию keystore и храните пароль отдельно. Не теряйте их: восстановить тот же ключ по APK нельзя.

3. Загрузите зашифрованные секреты окружения. Пароль вводится интерактивно, не вставляется в команду:

```bash
set -o pipefail
base64 < "$KEY" | tr -d '\r\n' | gh secret set SYTO_SIGNING_STORE_B64 \
  --repo sokolovvs1998-hub/Syto-pro --env syto-signing
gh secret set SYTO_SIGNING_STORE_PASSWORD \
  --repo sokolovvs1998-hub/Syto-pro --env syto-signing
```

4. Зафиксируйте открытый отпечаток сертификата, а не сам ключ:

```bash
CERT="$(keytool -exportcert -keystore "$KEY" -alias syto | openssl dgst -sha256 -r | cut -d ' ' -f 1)"
gh variable set SYTO_SIGNING_CERT_SHA256 --body "$CERT" \
  --repo sokolovvs1998-hub/Syto-pro --env syto-signing
```

Введите пароль, когда его запрашивает keytool. Отпечаток должен содержать 64 шестнадцатеричных символа.

5. В Actions повторно запустите workflow SYTO signed Family Beta (Re-run jobs), либо запустите его очередным коммитом в указанной ветке. Workflow не выпускает APK при отсутствии секретов, неправильном сертификате или ошибке сборки. Он проверяет подпись, ресурсы и отсутствие debuggable; публикует только APK, SHA256SUMS.txt и COMMIT.txt.

6. После успешной проверки используйте APK из `syto-family-signed`. Проверьте первую установку и экспорт дневника. Для каждого следующего релиза повышайте versionCode и проверяйте обновление с сохранением записей.

## Важно

- Не использовать общедоступный debug-ключ или ключ с паролем в Git. Не заменять существующий ключ при очередной сборке.
- Доступ к окружению подписи должен оставаться у доверенных участников; не запускайте непроверенный код с секретами.
- Если на телефоне уже стоит APK с другой подписью, сначала сделайте резервную копию, проверьте её и только затем планируйте перенос. Не удаляйте приложение с единственной копией дневника.
- Автоматическая публикация в Google Play и автоматическая установка обновлений не входят в этот процесс. Подписанный APK можно отправлять напрямую; установка подтверждается пользователем.
