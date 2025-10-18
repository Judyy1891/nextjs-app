import { NextApiRequest, NextApiResponse } from "next";

const rateLimitStore = new Map<string, { count: number; resetTime: number }>();

const RATE_LIMIT = 100;
const RATE_WINDOW = 60 * 1000;

function getRateLimitKey(req: NextApiRequest): string {
	const forwarded = req.headers["x-forwarded-for"];
	const ip = forwarded
		? typeof forwarded === "string"
			? forwarded.split(",")[0]
			: forwarded[0]
		: req.socket.remoteAddress || "unknown";
	return ip;
}

function checkRateLimit(key: string): {
	allowed: boolean;
	remaining: number;
	resetTime: number;
} {
	const now = Date.now();
	const record = rateLimitStore.get(key);

	if (!record || now > record.resetTime) {
		const resetTime = now + RATE_WINDOW;
		rateLimitStore.set(key, { count: 1, resetTime });
		return { allowed: true, remaining: RATE_LIMIT - 1, resetTime };
	}

	if (record.count >= RATE_LIMIT) {
		return { allowed: false, remaining: 0, resetTime: record.resetTime };
	}

	record.count++;
	return {
		allowed: true,
		remaining: RATE_LIMIT - record.count,
		resetTime: record.resetTime,
	};
}

export default async function handler(
	req: NextApiRequest,
	res: NextApiResponse
) {
	if (req.method === "GET") {
		const rateLimitKey = getRateLimitKey(req);
		const rateLimit = checkRateLimit(rateLimitKey);

		res.setHeader("X-RateLimit-Limit", RATE_LIMIT.toString());
		res.setHeader("X-RateLimit-Remaining", rateLimit.remaining.toString());
		res.setHeader(
			"X-RateLimit-Reset",
			new Date(rateLimit.resetTime).toISOString()
		);

		if (!rateLimit.allowed) {
			return res.status(429).json({
				error: "Too many requests",
				retryAfter: Math.ceil(
					(rateLimit.resetTime - Date.now()) / 1000
				),
			});
		}

		try {
			const API_URL = process.env.PODCAST_URL;

			const params = new URLSearchParams(
				req.query as Record<string, string>
			);
			const queryString = params.toString();
			const url = `${API_URL}/podcasts${
				queryString ? `?${queryString}` : ""
			}`;

			const response = await fetch(url, {
				headers: {
					"Content-Type": "application/json",
				},
				signal: AbortSignal.timeout(10000),
			});

			if (!response.ok) {
				throw new Error(`API responded with status ${response.status}`);
			}

			const data = await response.json();
			res.status(200).json(data);
		} catch (error) {
			console.error("Error fetching podcasts:", error);
			res.status(500).json({
				error: "Failed to fetch podcasts",
				message:
					error instanceof Error ? error.message : "Unknown error",
			});
		}
	} else {
		res.status(405).json({ message: "Método no permitido" });
	}
}
