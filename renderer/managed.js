/* Which Vextra server this build uses. Empty = the normal setting (Settings ▸ Server address).
   The release build and the website build can fix it so every copy shares one set of accounts (see README: "Run the live website with accounts").
   window.__VX_MANAGED = { serverUrl: 'https://…' }  – then only an admin of that server (ADMIN_USERS) can point an app somewhere else. */
window.__VX_MANAGED = window.__VX_MANAGED || null;
