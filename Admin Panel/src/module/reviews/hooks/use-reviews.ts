"use client";

import { useQuery } from "@tanstack/react-query";
import { ReviewService } from "../service/review.service";

export function useFlaggedReviews() {
  return useQuery({
    queryKey: ["admin", "reviews", "flagged"],
    queryFn: () => ReviewService.getFlaggedReviews(),
  });
}
