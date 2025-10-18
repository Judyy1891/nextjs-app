import type { NextApiRequest, NextApiResponse } from "next";

type HealthStatus = {
	status: "healthy" | "unhealthy";
	timestamp: string;
	uptime: number;
	services: {
		api: "up" | "down";
		graphql: "up" | "down";
	};
};

export default async function handler(
	req: NextApiRequest,
	res: NextApiResponse<HealthStatus>
) {
	if (req.method !== "GET") {
		return res.status(405).json({
			status: "unhealthy",
			timestamp: new Date().toISOString(),
			uptime: process.uptime(),
			services: { api: "down", graphql: "down" },
		});
	}

	try {
		const API_URL = process.env.PODCAST_URL;

		const apiCheck = await fetch(`${API_URL}/podcasts?limit=1`, {
			signal: AbortSignal.timeout(5000),
		})
			.then((r) => r.ok)
			.catch(() => false);

		const graphqlCheck = await fetch("http://localhost:3000/api/graphql", {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({
				query: "{ __typename }", //Simple query to verify if is working
			}),
			signal: AbortSignal.timeout(5000),
		})
			.then((r) => r.ok)
			.catch(() => false);

		const isHealthy = apiCheck && graphqlCheck;

		res.status(isHealthy ? 200 : 503).json({
			status: isHealthy ? "healthy" : "unhealthy",
			timestamp: new Date().toISOString(),
			uptime: process.uptime(),
			services: {
				api: apiCheck ? "up" : "down",
				graphql: graphqlCheck ? "up" : "down",
			},
		});
	} catch (error) {
		res.status(503).json({
			status: "unhealthy",
			timestamp: new Date().toISOString(),
			uptime: process.uptime(),
			services: {
				api: "down",
				graphql: "down",
			},
		});
	}
}
