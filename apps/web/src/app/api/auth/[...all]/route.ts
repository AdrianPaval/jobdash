import { getAuth } from "@/server/auth/get-auth";
import { handleAuthRequest } from "@/server/auth/handle-auth-request";

const handler = (request: Request) => handleAuthRequest(getAuth(), request);

export { handler as GET, handler as POST };
