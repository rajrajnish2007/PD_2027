# PD_2027

## Production Docker

Build the image:

```sh
docker build -t pd-2027 .
```

Copy `.env.example` to `.env.production` and replace every placeholder with
real values. Keep `.env.production` private and never commit it. The example
assumes a trusted HTTPS reverse proxy that replaces `X-Forwarded-Proto` with
the actual protocol; only enable `DJANGO_TRUST_X_FORWARDED_PROTO` when that is
true. Enable HSTS only after HTTPS is working correctly for the whole site.
For Gmail SMTP, use an app password, not the account password.

Run database migrations before starting the service, and keep the SQLite
database in a named volume so it survives container replacement:

```sh
docker run --rm \
  --env-file .env.production \
  -v pd-2027-data:/app/data \
  pd-2027 python manage.py migrate --noinput

docker run -d --name pd-2027 -p 8000:8000 \
  --env-file .env.production \
  -v pd-2027-data:/app/data \
  pd-2027
```

The container serves collected static files with WhiteNoise. With
`DJANGO_DEBUG=False`, secure session and CSRF cookies and HTTPS redirects are
enabled. If TLS terminates at a reverse proxy, configure that proxy to replace
`X-Forwarded-Proto` and keep the corresponding trust setting enabled. Review
`python manage.py check --deploy` using the production environment before
launching. Registrations are saved only after the SMTP server accepts the
confirmation email; a failed email send is reported to the user and is not
saved. SMTP acceptance does not guarantee eventual delivery to the recipient's
inbox.

SQLite is retained from the current project configuration; use a managed
database for deployments that need concurrent writes or multiple application
replicas.
