import { useState, useEffect } from 'react';

interface Podcast {
	id: string;
	title: string;
	description: string;
	categoryName: string;
	publisherName: string;
	images: {
        wide: string;
    };
}

export type SearchType = 'title' | 'categoryName' | 'search';

interface UsePodcastsOptions {
  page?: number;
  limit?: number;
  searchTerm?: string;
  searchType?: SearchType;
}

export function usePodcastsGraphQL(options: UsePodcastsOptions = {}) {
  const [podcasts, setPodcasts] = useState<Podcast[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rateLimitInfo, setRateLimitInfo] = useState({
    limit: 0,
    remaining: 0,
    reset: ''
  });

  const { page = 1, limit = 10, searchTerm = '', searchType = 'search' } = options;

  useEffect(() => {
    const fetchPodcasts = async () => {
      setIsLoading(true);
      setError(null);

      const variables: any = { page, limit };
      
      if (searchTerm) {
        if (searchType === 'title') {
          variables.title = searchTerm;
        } else if (searchType === 'categoryName') {
          variables.categoryName = searchTerm;
        } else {
          variables.search = searchTerm;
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
            title
            description
            categoryName
            publisherName
            images {
              wide
            }
          }
        }
      `;

      try {
        const response = await fetch('/api/graphql', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ query, variables })
        });

        setRateLimitInfo({
          limit: parseInt(response.headers.get('X-RateLimit-Limit') || '0'),
          remaining: parseInt(response.headers.get('X-RateLimit-Remaining') || '0'),
          reset: response.headers.get('X-RateLimit-Reset') || ''
        });

        if (response.status === 429) {
          throw new Error('Too many requests. Please wait a moment.');
        }

        const result = await response.json();

        if (result.errors) {
          throw new Error(result.errors[0].message);
        }

        setPodcasts(result.data.podcasts);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unknown error');
        setPodcasts([]);
      } finally {
        setIsLoading(false);
      }
    };

    fetchPodcasts();
  }, [page, limit, searchTerm, searchType]);

  return { podcasts, isLoading, error, rateLimitInfo };
}