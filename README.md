# PD_2027

## Production Docker

Build the image:

```sh
docker build -t pd-2027 .
```

Set a strong `DJANGO_SECRET_KEY` and the public hostname in
`DJANGO_ALLOWED_HOSTS` before starting the container. Keep the SQLite database
in a named volume so it survives container replacement:

```sh
docker run --rm \
  -e DJANGO_SECRET_KEY="replace-with-a-long-random-secret" \
  -e DJANGO_ALLOWED_HOSTS="example.com" \
  -v pd-2027-data:/app/data \
  pd-2027 python manage.py migrate --noinput

docker run -d --name pd-2027 -p 8000:8000 \
  -e DJANGO_SECRET_KEY="replace-with-a-long-random-secret" \
  -e DJANGO_ALLOWED_HOSTS="example.com" \
  -v pd-2027-data:/app/data \
  pd-2027
```

  The container serves collected static files with WhiteNoise. Production enables
  secure session and CSRF cookies by default. Terminate HTTPS at your reverse
  proxy; set `DJANGO_SECURE_SSL_REDIRECT=True` only when the app can correctly
  detect HTTPS, and configure HSTS at the HTTPS-facing proxy. SQLite is retained
  from the current project configuration; use a managed database for deployments
  that need concurrent writes or multiple application replicas.
