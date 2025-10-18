import { useDebounce } from "@/components/hooks/useDebounce";
import {
	SearchType,
	usePodcastsGraphQL,
} from "@/components/hooks/usePodcastsGraphQL";
import { Geist, Geist_Mono } from "next/font/google";
import Image from "next/image";
import { useEffect, useState } from "react";

const geistSans = Geist({
	variable: "--font-geist-sans",
	subsets: ["latin"],
});

const geistMono = Geist_Mono({
	variable: "--font-geist-mono",
	subsets: ["latin"],
});

export default function Home() {
	const [input, setInput] = useState("");
	const [searchType, setSearchType] = useState<SearchType>("search");
	const [page, setPage] = useState(1);
	const [hasMore, setHasMore] = useState(true);
	const [healthStatus, setHealthStatus] = useState<any>(null);
	const limit = 5;

	const debouncedSearch = useDebounce(input, 500);

	const { podcasts, isLoading, error, rateLimitInfo } = usePodcastsGraphQL({
		page,
		limit,
		searchTerm: debouncedSearch,
		searchType,
	});

	useEffect(() => {
		const checkHasMore = async () => {
			const variables: any = { page: page + 1, limit };

			if (debouncedSearch) {
				if (searchType === "title") {
					variables.title = debouncedSearch;
				} else if (searchType === "categoryName") {
					variables.categoryName = debouncedSearch;
				} else {
					variables.search = debouncedSearch;
				}
			}

			const query = `
        query GetPodcasts(
          $page: Int
          $limit: Int
          $title: String
          $categoryName: String
          $search: String
        ) {
          podcasts(
            page: $page
            limit: $limit
            title: $title
            categoryName: $categoryName
            search: $search
          ) {
            id
          }
        }
      `;

			try {
				const response = await fetch("/api/graphql", {
					method: "POST",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify({ query, variables }),
				});

				const result = await response.json();
				setHasMore(result.data?.podcasts?.length > 0);
			} catch {
				setHasMore(false);
			}
		};

		if (podcasts.length > 0 && podcasts.length >= limit) {
			checkHasMore();
		}
	}, [page, limit, debouncedSearch, searchType, podcasts.length]);

	useEffect(() => {
		const checkHealth = async () => {
			try {
				const response = await fetch("/api/health");
				const data = await response.json();
				setHealthStatus(data);
			} catch {
				setHealthStatus({ status: "unhealthy" });
			}
		};

		checkHealth();
		const interval = setInterval(checkHealth, 30000);
		return () => clearInterval(interval);
	}, []);

	useEffect(() => {
		setPage(1);
	}, [debouncedSearch, searchType]);

	const handlePrevPage = () => {
		if (page > 1) {
			setPage(page - 1);
		}
	};

	const handleNextPage = () => {
		if (hasMore) {
			setPage(page + 1);
		}
	};

	return (
		<main
			className={`flex flex-col gap-[32px] row-start-2 items-start p-8 ${geistSans.className} ${geistMono.className} font-sans`}
		>
			<div className="w-full flex items-center justify-between">
				<h1 className="text-3xl font-bold text-center">Podcasts</h1>
				<div className="flex items-center gap-x-5">
					{healthStatus && (
						<div
							className={`px-3 py-1 rounded-full text-sm ${
								healthStatus.status === "healthy"
									? "bg-green-100 text-green-800"
									: "bg-red-100 text-red-800"
							}`}
						>
							{healthStatus.status === "healthy"
								? "✓ API Online"
								: "✗ API Offline"}
						</div>
					)}
					{rateLimitInfo.limit > 0 && (
						<div className="text-sm text-gray-600">
							Rate limit: {rateLimitInfo.remaining}/
							{rateLimitInfo.limit} remaining requests
						</div>
					)}
				</div>
			</div>
			<div className="flex w-[20rem] gap-x-5">
				<input
					type="text"
					value={input}
					placeholder="Search..."
					onChange={(e) => setInput(e.target.value)}
					className="border rounded-md px-3 py-2 w-full"
				/>
				<select
					value={searchType}
					onChange={(e) =>
						setSearchType(e.target.value as SearchType)
					}
					className="border rounded-md px-3 py-2 cursor-pointer bg-black"
				>
					<option value="search">All fields</option>
					<option value="title">Title</option>
					<option value="categoryName">Category</option>
				</select>
			</div>
			{error && (
				<div className="bg-red-50 text-red-600 p-4 rounded-md">
					Error: {error}
				</div>
			)}

			{isLoading ? (
				<div className="flex items-center justify-center py-8">
					<p className="text-gray-600">Searching...</p>
				</div>
			) : podcasts && podcasts.length > 0 ? (
				<div className="flex flex-col items-center gap-y-10">
					<ul className="w-full border rounded-lg divide-y">
						{podcasts.map((pod) => (
							<li
								key={pod.id}
								className="flex justify-start gap-x-2 px-4 py-3 hover:bg-gray-900 rounded-lg transition-colors"
							>
								{pod.images.wide && (
									<Image
										src={pod.images.wide}
										alt={pod.title}
										width={180}
										height={120}
										className="rounded-sm"
									/>
								)}
								<div>
									<h3 className="font-medium">{pod.title}</h3>
									<p className="text-xs text-gray-600">
										Publisher: {pod.publisherName}
									</p>
									<p className="text-xs text-gray-600">
										Category: {pod.categoryName}
									</p>
									<p className="text-sm text-gray-500 mt-1">
										{pod.description}
									</p>
								</div>
							</li>
						))}
					</ul>

					<div className="flex items-center justify-center gap-4">
						<button
							onClick={handlePrevPage}
							disabled={page <= 1}
							className="px-4 py-2 border rounded-md disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer hover:bg-gray-600 transition-colors"
						>
							Previous
						</button>
						<span className="text-sm text-gray-600">
							Page {page}
						</span>
						<button
							onClick={handleNextPage}
							disabled={!hasMore}
							className="px-4 py-2 border rounded-md disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer hover:bg-gray-600 transition-colors"
						>
							Next
						</button>
					</div>
				</div>
			) : (
				<div className="flex items-center justify-center py-8">
					<p className="text-gray-600">No results founded.</p>
				</div>
			)}
		</main>
	);
}
