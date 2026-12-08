"""Task 18: production server. gunicorn manages processes, uvicorn workers run the async app."""
import multiprocessing
import os

bind = f"0.0.0.0:{os.getenv('PORT', '8000')}"
worker_class = "uvicorn.workers.UvicornWorker"
# the model is ~6 MB in memory per worker, and predict() is CPU work: about one worker per core
workers = int(os.getenv("WEB_CONCURRENCY", min(4, multiprocessing.cpu_count())))
timeout = 30
graceful_timeout = 20         # finish running requests before a restart/deploy
keepalive = 5
max_requests = 5000           # a worker restarts after this many requests (keeps memory flat)
max_requests_jitter = 500
accesslog = None              # our own JSON access log (app/observability.py) is used instead
errorlog = "-"
