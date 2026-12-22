

export interface PlatformStatsResponseDto {
  totalUsers: number;
  totalAdmins: number;
  totalAuthors: number;
  totalRegularUsers: number;

  totalArticles: number;
  publishedArticles: number;
  draftArticles: number;

  totalCategories: number;
  totalComments: number;
  totalSubscribers: number;

  articlesPerCategory: Record<string, number>;

  averageNewUsersPerDay: number;
  averageNewUsersPerWeek: number;
  averageNewUsersPerMonth: number;
}
