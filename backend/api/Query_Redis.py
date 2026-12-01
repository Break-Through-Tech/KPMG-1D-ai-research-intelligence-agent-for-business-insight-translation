"""Read transcripts left in Redis by older versions of the chat backend."""

import json
import os

import redis

_redis = redis.Redis.from_url(
    os.getenv("REDIS_URL", "redis://localhost:6379/0"),
    decode_responses=True,
    socket_connect_timeout=1,
    socket_timeout=1,
)


def get_messages(conversation_id):
    """Read the cached transcript in order, if present."""
    key = f"conversation:{conversation_id}:messages"
    return [json.loads(item) for item in _redis.lrange(key, 0, -1)]


def delete_messages(conversation_id):
    """Remove a cached transcript, so a deleted conversation can't be recovered from Redis later."""
    _redis.delete(f"conversation:{conversation_id}:messages")
