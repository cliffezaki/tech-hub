import { createHmac, timingSafeEqual } from "node:crypto"

export function signWorkerRequest(secret, timestamp) {
    return createHmac("sha256", secret).update(`indexnow-worker:${timestamp}`).digest("hex")
}

export function validWorkerRequest(secret, timestamp, signature, now = Date.now()) {
    if (!secret || !/^\d{13}$/.test(timestamp || "") || Math.abs(now - Number(timestamp)) > 120_000 ||
        !/^[a-f0-9]{64}$/.test(signature || "")) return false
    return timingSafeEqual(Buffer.from(signature, "hex"), Buffer.from(signWorkerRequest(secret, timestamp), "hex"))
}
