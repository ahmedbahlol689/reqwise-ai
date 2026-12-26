import {expect,it,vi} from "vitest";
const mocks=vi.hoisted(()=>({findUnique:vi.fn(),createManyAndReturn:vi.fn(),createSession:vi.fn()}));
vi.mock("@/lib/auth",()=>({hashPassword:async()=>"fixture",createSession:mocks.createSession}));
vi.mock("@/lib/prisma",()=>({prisma:{user:mocks}}));
import {POST} from "./route";
it("returns a conflict when a concurrent registration claims the email after lookup", async()=>{
  mocks.findUnique.mockResolvedValue(null);mocks.createManyAndReturn.mockResolvedValue([]);
  const result=await POST(new Request("http://localhost/register",{method:"POST",body:JSON.stringify({name:"Tester",email:"qa@example.invalid",password:"synthetic-password"})}));
  expect(mocks.createManyAndReturn).toHaveBeenCalledWith(expect.objectContaining({skipDuplicates:true}));
  expect(result.status).toBe(409);expect(mocks.createSession).not.toHaveBeenCalled();
});
