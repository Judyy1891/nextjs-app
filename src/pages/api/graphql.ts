import { ApolloServer } from "@apollo/server";
import { startServerAndCreateNextHandler } from "@as-integrations/next";
import { gql } from "graphql-tag";
import type { NextApiRequest, NextApiResponse } from "next";

const rateLimitStore = new Map<string, { count: number; resetTime: number }>();
const RATE_LIMIT = 100;
const RATE_WINDOW = 60 * 1000; // 1 min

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

interface PodcastImages {
	default: string | null;
	featured: string | null;
	thumbnail: string | null;
	wide: string | null;
}

interface Podcast {
	id: string;
	title: string;
	description: string;
	categoryName: string;
	publisherName: string;
	images: PodcastImages;
}

interface PodcastsArgs {
	page?: number;
	limit?: number;
	title?: string;
	categoryName?: string;
	search?: string;
}

interface Context {
	req: NextApiRequest;
	res: NextApiResponse;
}

const typeDefs = gql`
	type PodcastImages {
		default: String
		featured: String
		thumbnail: String
		wide: String
	}

	type Podcast {
		id: ID!
		title: String!
		description: String
		categoryName: String
		publisherName: String
		images: PodcastImages!
	}

	type Query {
		podcasts(
			page: Int
			limit: Int
			title: String
			categoryName: String
			search: String
		): [Podcast!]!
	}
`;

const resolvers = {
	Query: {
		podcasts: async (
			_parent: unknown,
			args: PodcastsArgs,
			context: Context
		): Promise<Podcast[]> => {
			const { page, limit, title, categoryName, search } = args;
			const API_URL = process.env.PODCAST_URL;

			const params = new URLSearchParams();
			if (page) params.append("page", page.toString());
			if (limit) params.append("limit", limit.toString());
			if (title) params.append("title", title);
			if (categoryName) params.append("categoryName", categoryName);
			if (search) params.append("search", search);

			const queryString = params.toString();
			const url = `${API_URL}/podcasts${
				queryString ? `?${queryString}` : ""
			}`;

			const response = await fetch(url, {
				signal: AbortSignal.timeout(10000),
			});

			if (!response.ok) {
				throw new Error(`API error: ${response.status}`);
			}

			return response.json();
		},
	},
};

const server = new ApolloServer({
	typeDefs,
	resolvers,
});

const handler = startServerAndCreateNextHandler(server, {
	context: async (req, res) => ({ req, res }),
});

export default async function graphqlHandler(
	req: NextApiRequest,
	res: NextApiResponse
) {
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
			retryAfter: Math.ceil((rateLimit.resetTime - Date.now()) / 1000),
		});
	}

	return handler(req, res);
}
