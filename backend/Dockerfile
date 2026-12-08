# Task 18: the Rozzy API image. Build from the REPO ROOT:  docker build -f backend/Dockerfile -t rozzy-api .
# Stage 1 builds the Python environment; stage 2 is the small runtime image, running as a normal user.

FROM python:3.13-slim AS build
ENV PIP_NO_CACHE_DIR=1 PIP_DISABLE_PIP_VERSION_CHECK=1
WORKDIR /src
COPY nlu ./nlu
COPY backend/requirements.txt ./requirements.txt
# requirements.txt has "-e ./nlu" (editable, for development). In the image the NLU package is installed normally.
RUN python -m venv /venv \
 && grep -v '^-e' requirements.txt > requirements.docker.txt \
 && /venv/bin/pip install ./nlu -r requirements.docker.txt gunicorn

FROM python:3.13-slim AS runtime
ENV PATH="/venv/bin:$PATH" \
    PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    ROZZY_ENV=production \
    ROZZY_TRUST_PROXY=1 \
    ROZZY_CATALOGUE=/app/catalogue/products.json \
    ROZZY_MODEL=/app/nlu/models/rozzy_nlu_v3.joblib
RUN useradd --create-home --uid 10001 rozzy
WORKDIR /app/backend
COPY --from=build /venv /venv
COPY catalogue /app/catalogue
COPY nlu/models /app/nlu/models
COPY backend/app ./app
COPY backend/migrations ./migrations
COPY backend/alembic.ini backend/gunicorn.conf.py ./
USER rozzy
EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=3s --start-period=20s --retries=3 \
  CMD python -c "import urllib.request,sys; sys.exit(0 if urllib.request.urlopen('http://127.0.0.1:8000/v1/ready', timeout=2).status == 200 else 1)"
# Each worker loads the model once at start-up (lifespan). Tables: run `alembic upgrade head` before the first start.
CMD ["gunicorn", "app.main:app", "-c", "gunicorn.conf.py"]
