import { control } from "../../lib/worker-control.mjs"

export default async function schedule(_request, context) {
    await control(context, { action: "tick" })
}
// Top of each UTC hour. Only due workflows are dispatched.
export const config = { schedule: "0 * * * *" }
