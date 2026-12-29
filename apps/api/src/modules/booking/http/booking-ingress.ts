import type { RequestHandler } from "express";
import { PROBLEM_CONTENT_TYPE } from "@mds/contracts";
import { toProblemDetails } from "../../../common/problem-details.js";
import { busy } from "../application/booking-lane.js";

// Bound open requests even before Redis, body parsing and authentication.
export function bookingIngress(limit: number): RequestHandler {
  let open = 0;
  return (req, res, next) => {
    if (open >= limit) {
      res.setHeader("Retry-After", "2");
      res.status(503).type(PROBLEM_CONTENT_TYPE).json(toProblemDetails(busy(), req.originalUrl));
      return;
    }
    open++;
    const release = () => {
      res.off("close", release);
      res.off("finish", release);
      open--;
    };
    res.once("finish", release);
    res.once("close", release);
    next();
  };
}
