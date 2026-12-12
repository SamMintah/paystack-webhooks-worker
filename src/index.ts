import { createApp } from "./app";
import { HttpPaystackClient } from "./paystack/http-client";

export default createApp((env) => new HttpPaystackClient(env.PAYSTACK_SECRET_KEY));
