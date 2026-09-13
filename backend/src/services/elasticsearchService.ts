import { Client } from "@elastic/elasticsearch";
import dotenv from "dotenv";
import { database } from "../config/database";

dotenv.config();

const elasticsearchClient = new Client({
  node:
    process.env.ELASTICSEARCH_URL ||
    "http://localhost:9200",
});

export const EMAIL_INDEX = "reachinbox-emails";

export interface SearchableEmail {
  id: string;
  sender?: string | null;
  recipient: string;
  subject: string;
  body: string;
  scheduled_at: string;
  sent_at?: string | null;
  status: string;
  created_at: string;
}

export async function ensureEmailIndex(): Promise<void> {
  const exists = await elasticsearchClient.indices.exists({
    index: EMAIL_INDEX,
  });

  if (exists) {
    return;
  }

  await elasticsearchClient.indices.create({
    index: EMAIL_INDEX,
    mappings: {
      properties: {
        id: { type: "keyword" },
        sender: { type: "keyword" },
        recipient: { type: "keyword" },
        subject: { type: "text" },
        body: { type: "text" },
        scheduled_at: { type: "date" },
        sent_at: { type: "date" },
        status: { type: "keyword" },
        created_at: { type: "date" },
      },
    },
  });

  console.log(
    `Elasticsearch index "${EMAIL_INDEX}" created.`
  );
}

export async function indexEmail(
  email: SearchableEmail
): Promise<void> {
  await elasticsearchClient.index({
    index: EMAIL_INDEX,
    id: email.id,
    document: email,
    refresh: "wait_for",
  });
}

export async function updateIndexedEmail(
  email: Partial<SearchableEmail> & { id: string }
): Promise<void> {
  const { id, ...changes } = email;

  await elasticsearchClient.update({
    index: EMAIL_INDEX,
    id,
    doc: changes,
    refresh: "wait_for",
  });
}

export async function indexExistingEmails(): Promise<void> {
  const result = await database.query(`
    SELECT
      id,
      sender,
      recipient,
      subject,
      body,
      scheduled_at,
      sent_at,
      status,
      created_at
    FROM emails
  `);

  for (const email of result.rows) {
    await indexEmail({
      id: email.id,
      sender: email.sender,
      recipient: email.recipient,
      subject: email.subject,
      body: email.body,
      scheduled_at: new Date(
        email.scheduled_at
      ).toISOString(),
      sent_at: email.sent_at
        ? new Date(email.sent_at).toISOString()
        : null,
      status: email.status,
      created_at: new Date(
        email.created_at
      ).toISOString(),
    });
  }

  console.log(
    `Indexed ${result.rows.length} existing email(s) into Elasticsearch.`
  );
}

export async function searchEmails(
  query: string,
  status?: string
) {
  const must: object[] = [];

  if (query.trim()) {
    must.push({
      multi_match: {
        query: query.trim(),
        fields: [
          "recipient",
          "sender",
          "subject",
          "body",
        ],
      },
    });
  }

  if (status) {
    must.push({
      term: {
        status,
      },
    });
  }

  const result = await elasticsearchClient.search({
    index: EMAIL_INDEX,
    query: must.length
      ? { bool: { must } }
      : { match_all: {} },
    sort: [
      {
        created_at: {
          order: "desc",
        },
      },
    ],
  });

  return result.hits.hits.map((hit) => hit._source);
}

export async function checkElasticsearch(): Promise<void> {
  await elasticsearchClient.ping();
  console.log("Elasticsearch connection is ready.");
}

export { elasticsearchClient };