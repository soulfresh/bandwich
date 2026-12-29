/** Types generated for queries found in "src/queries/users.sql" */
import { PreparedQuery } from '@pgtyped/runtime';

/** 'FindUserIdByAuthId' parameters type */
export interface IFindUserIdByAuthIdParams {
  authId: string;
}

/** 'FindUserIdByAuthId' return type */
export interface IFindUserIdByAuthIdResult {
  /** UUID v7 */
  id: string;
}

/** 'FindUserIdByAuthId' query type */
export interface IFindUserIdByAuthIdQuery {
  params: IFindUserIdByAuthIdParams;
  result: IFindUserIdByAuthIdResult;
}

const findUserIdByAuthIdIR: any = {"usedParamSet":{"authId":true},"params":[{"name":"authId","required":true,"transform":{"type":"scalar"},"locs":[{"a":37,"b":44}]}],"statement":"SELECT id FROM users WHERE auth_id = :authId!"};

/**
 * Query generated from SQL:
 * ```
 * SELECT id FROM users WHERE auth_id = :authId!
 * ```
 */
export const findUserIdByAuthId = new PreparedQuery<IFindUserIdByAuthIdParams,IFindUserIdByAuthIdResult>(findUserIdByAuthIdIR);


