const express = require("express");
const axios = require("axios");

const app = express();
app.use(express.json());

const ASANA_PAT = process.env.ASANA_PAT;
const ASANA_PROJECT_GID = process.env.ASANA_PROJECT_GID;
const CF_STATUS_GID = process.env.CF_STATUS_GID;
const CF_STATUS_ENUM_ARRIVAL = process.env.CF_STATUS_ENUM_ARRIVAL;
const CF_STATUS_ENUM_MID = process.env.CF_STATUS_ENUM_MID;
const CF_STATUS_ENUM_NONE = process.env.CF_STATUS_ENUM_NONE;
const CF_LISTING_ID_GID = process.env.CF_LISTING_ID_GID;

async function getTask(taskGid) {
  const res = await axios.get(
    `https://app.asana.com/api/1.0/tasks/${taskGid}?opt_fields=projects,custom_fields`,
    { headers: { Authorization: `Bearer ${ASANA_PAT}` } }
  );
  return res.data.data;
}

function getField(task, gid) {
  return task.custom_fields.find(f => f.gid === gid);
}

async function getStatusFromHostifyStub(listingId) {
  if (listingId.endsWith("ARR")) return "arrival";
  if (listingId.endsWith("MID")) return "mid";
  return "none";
}

async function setStatus(taskGid, status) {
  const map = {
    arrival: CF_STATUS_ENUM_ARRIVAL,
    mid: CF_STATUS_ENUM_MID,
    none: CF_STATUS_ENUM_NONE
  };

  await axios.put(
    `https://app.asana.com/api/1.0/tasks/${taskGid}`,
    { data: { custom_fields: { [CF_STATUS_GID]: map[status] } } },
    { headers: { Authorization: `Bearer ${ASANA_PAT}` } }
  );
}

app.post("/asana/webhook", async (req, res) => {
  if (req.headers["x-hook-secret"]) {
    res.set("X-Hook-Secret", req.headers["x-hook-secret"]);
    return res.sendStatus(200);
  }

  res.sendStatus(200);

  for (const e of req.body.events || []) {
    if (e.resource.resource_type !== "task") continue;

    const task = await getTask(e.resource.gid);
    const inProject = task.projects.some(p => p.gid === ASANA_PROJECT_GID);
    if (!inProject) continue;

    const listingField = getField(task, CF_LISTING_ID_GID);
    if (!listingField?.text_value) continue;

    const status = await getStatusFromHostifyStub(listingField.text_value);
    await setStatus(task.gid, status);
  }
});

app.get("/", (_, res) => res.send("OK"));
app.listen(process.env.PORT || 3000);
