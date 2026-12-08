"""Task 18: load test for POST /v1/parse (no k6 needed).

    python loadtest/load_parse.py http://localhost:8000 --concurrency 20 --seconds 20 [--unique]

Every request is a different sentence with --unique (the cache cannot help), otherwise the 12 sample sentences repeat.
Prints requests/second and latency p50/p95/p99. Needs: pip install httpx
"""
import argparse
import asyncio
import random
import statistics
import time

import httpx

SENTENCES = [
    "do kilo ata 40 rupee", "2 kilo ata 3 kilo cheeni", "ata 40 rupay cheeni 50 rupay", "3 kilo atta 100 rupee ki",
    "50 rupee ki ilachi", "paune kilo chana daal 35 rupee ki aur 2 chhatank namak do sau rupee", "2 ande 120 rupe dargen k hisab se",
    "10 kilo ata 160 rupee kilo k hisab se", "sawa kilo chai patti 600 rupaye kilo de hisab naal", "teen kilo cheeni 150 rupay",
    "adha kilo dahi 400 rupe kilo de hisaab naal", "ek dozen kela 120 rupay dozen",
]


def make_sentence(unique):
    if not unique:
        return random.choice(SENTENCES)
    return f"{random.randint(1, 99)} kilo {random.choice(['ata', 'cheeni', 'chawal', 'daal chana', 'namak'])} {random.randint(10, 999)} rupee"


async def worker(client, url, stop_at, unique, latencies, errors):
    while time.perf_counter() < stop_at:
        t0 = time.perf_counter()
        try:
            r = await client.post(url, json={"text": make_sentence(unique)})
            ok = r.status_code == 200
        except httpx.HTTPError:
            ok = False
        latencies.append((time.perf_counter() - t0) * 1000)
        if not ok:
            errors.append(1)


async def main(args):
    url = args.base_url.rstrip("/") + "/v1/parse"
    latencies, errors = [], []
    async with httpx.AsyncClient(timeout=30, limits=httpx.Limits(max_connections=args.concurrency)) as client:
        await client.post(url, json={"text": "do kilo ata"})        # warm up
        stop_at = time.perf_counter() + args.seconds
        started = time.perf_counter()
        await asyncio.gather(*[worker(client, url, stop_at, args.unique, latencies, errors) for _ in range(args.concurrency)])
        took = time.perf_counter() - started
    latencies.sort()
    pct = lambda p: latencies[min(len(latencies) - 1, int(len(latencies) * p))]
    print(f"concurrency={args.concurrency} unique={args.unique} requests={len(latencies)} errors={len(errors)} "
          f"rps={len(latencies) / took:.0f} p50={pct(0.50):.0f}ms p95={pct(0.95):.0f}ms p99={pct(0.99):.0f}ms "
          f"mean={statistics.mean(latencies):.0f}ms")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("base_url")
    ap.add_argument("--concurrency", type=int, default=20)
    ap.add_argument("--seconds", type=int, default=20)
    ap.add_argument("--unique", action="store_true")
    asyncio.run(main(ap.parse_args()))
