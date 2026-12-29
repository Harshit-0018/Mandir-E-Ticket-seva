# Notification incident checklist

1. In console System status, inspect worker heartbeat, oldest pending event, pending count and failures. A provider cooldown can coexist with a healthy worker. A rising backlog or repeated cycles above 15 seconds needs investigation.
2. Confirm the underlying booking or cancellation independently. Use the booking and QR validation flows for admission. Never rebook or refund solely because a message is late. Use the temple's on-site emergency procedure directly during incidents.
3. Check provider availability and quota. Do not share message payloads, credentials or recipient addresses. Automatic recovery probes resume after cooldown. If a worker stopped, confirm the replacement is healthy and allow two minutes after the last renewal for abandoned work to return.
4. The outbox retries failed deliveries up to ten attempts with exponential delays. Completed channels are skipped on retry. After fixing the cause, check provider history before using **Send again** for a failed event type. A type-level replay can affect multiple messages. A timeout is not evidence of non-delivery.
5. Check the oldest pending age falls, the heartbeat continues and the affected type clears. Record actual delay and any uncertain outcomes. Avoid overlapping old and new workers in a rollback. Never edit ownership tokens, delete pending events or reset the queue by hand.
