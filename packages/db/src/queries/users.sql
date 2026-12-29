/* @name FindUserIdByAuthId */
SELECT id FROM users WHERE auth_id = :authId!;
