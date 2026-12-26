import { it, expect } from "vitest";
import { composeStory, proposedStoryCorrection } from "./story-wording";
import { userStoryDraftSchema } from "./validation";

const clauses = { role: "student", feature: "track a request", benefit: "so that I know its status" };
it("validates the normalized clause and composes one connector", () => {
  expect(userStoryDraftSchema.shape.benefit.parse(clauses.benefit)).toBe("I know its status");
  expect(userStoryDraftSchema.shape.benefit.safeParse("so that ").success).toBe(false);
  expect(composeStory(clauses)).toBe("As a student, I want to track a request so that I know its status.");
});
it("previews only unchanged legacy compositions", () => {
  const story = "As a student, I want track a request so that so that I know its status.";
  expect(proposedStoryCorrection({ ...clauses, story })).toBe(composeStory(clauses));
  expect(proposedStoryCorrection({ ...clauses, story: "Manually edited." })).toBeNull();
});

it.each([
  ["administrator","approve a reservation","I can confirm the booking","As an administrator, I want to approve a reservation so that I can confirm the booking."],
  ["Students and support staff","submit a request","I can track its progress","As a student or a support staff member, I want to submit a request so that I can track its progress."],
  ["user","to view tickets","I can follow updates","As a user, I want to view tickets so that I can follow updates."],
  ["research and development engineer","review results","I can verify the design","As a research and development engineer, I want to review results so that I can verify the design."],
  ["member","a receipt","I can prove payment","As a member, I want a receipt so that I can prove payment."],
])("composes an English story for %s", (role,feature,benefit,expected) => {
  expect(composeStory({role,feature,benefit})).toBe(expected);
});
