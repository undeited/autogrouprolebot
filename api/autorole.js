export default async function handler(req, res) {
  const authHeader = req.headers.authorization;
  if (
    process.env.CRON_SECRET &&
    authHeader !== `Bearer ${process.env.CRON_SECRET}`
  ) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  const GROUP_ID = process.env.ROBLOX_GROUP_ID;
  const API_KEY = process.env.ROBLOX_API_KEY;
  const DEFAULT_ROLE_ID = process.env.DEFAULT_ROLE_ID;
  const MEMBER_ROLE_ID = process.env.MEMBER_ROLE_ID;

  if (!GROUP_ID || !API_KEY || !DEFAULT_ROLE_ID || !MEMBER_ROLE_ID) {
    return res.status(500).json({ error: "Missing environment variables" });
  }

  try {
    const filter = encodeURIComponent(`role == 'groups/${GROUP_ID}/roles/${DEFAULT_ROLE_ID}'`);
    const listUrl = `https://apis.roblox.com/cloud/v2/groups/${GROUP_ID}/memberships?maxPageSize=50&filter=${filter}`;

    const listResponse = await fetch(listUrl, {
      method: "GET",
      headers: {
        "x-api-key": API_KEY,
        "Content-Type": "application/json",
      },
    });

    if (!listResponse.ok) {
      const errorText = await listResponse.text();
      return res.status(listResponse.status).json({
        error: "Failed to fetch group memberships",
        details: errorText,
      });
    }

    const data = await listResponse.json();
    const memberships = data.groupMemberships || [];

    if (memberships.length === 0) {
      return res.status(200).json({ message: "No new members to promote." });
    }

    const results = [];
    for (const member of memberships) {
      const updateUrl = `https://apis.roblox.com/cloud/v2/${member.path}`;

      const updateResponse = await fetch(updateUrl, {
        method: "PATCH",
        headers: {
          "x-api-key": API_KEY,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          role: `groups/${GROUP_ID}/roles/${MEMBER_ROLE_ID}`,
        }),
      });

      if (updateResponse.ok) {
        results.push({ member: member.path, status: "promoted" });
      } else {
        const err = await updateResponse.text();
        results.push({ member: member.path, status: "failed", error: err });
      }
    }

    return res.status(200).json({
      processed: results.length,
      results,
    });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
}
