import { expect, it } from "vitest";
import { storyKey, scenarioKey } from "./generated-artifact-identity";

it("matches equivalent clauses and unordered criteria while retaining distinct benefits and criteria", () => {
  const story = {role:"طالب",feature:"إرسال طلب",benefit:"receive a receipt",acceptanceCriteria:["Visible","Saved"]};
  expect(storyKey(story)).toBe(storyKey({...story,feature:"  إرسال  طلب ",benefit:"so that receive a receipt",acceptanceCriteria:["Saved","Visible"]}));
  expect(storyKey(story)).not.toBe(storyKey({...story,benefit:"receive a refund"}));
  expect(storyKey(story)).not.toBe(storyKey({...story,acceptanceCriteria:["Visible"]}));
});
it("preserves meaningful scenario differences including order of steps and exception paths", () => {
  const scenario = {name:"Send",primaryActor:"Member",description:"Submit a ticket",secondaryActors:["System","Agent"],
    preconditions:[],mainFlow:["Validate","Save"],alternativeFlows:[],exceptionFlows:[],postconditions:["Receipt"]};
  expect(scenarioKey(scenario)).toBe(scenarioKey({...scenario,secondaryActors:["Agent","System"]}));
  for (const changes of [{mainFlow:["Save","Validate"]},{exceptionFlows:["Cancel"]},{description:"Manually revised description"}]) {
    expect(scenarioKey(scenario)).not.toBe(scenarioKey({...scenario,...changes}));
  }
});

it("recognizes demo stories generated before workflow titles were quoted", () => {
  const item = {role:"student",feature:"request tracking",benefit:"I can track work",acceptanceCriteria:["The user can complete the request tracking workflow."]};
  expect(storyKey({...item,feature:"complete the “Request tracking” workflow"})).toBe(storyKey(item));
});
