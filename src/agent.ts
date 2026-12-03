
import ollama, { type Message, type Tool } from "ollama";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { fileURLToPath } from "node:url";

const MODEL = "qwen3:1.7b";

type InventoryItem = {
  sku: string;
  name: string;
  available: string;
  reorder_point: number;
  supplier_code: string;
};

async function main() {
  const question = process.argv.slice(2).join(" ");

  if (!question) {
    console.log('Usage: node dist/agent.js "Your question"');
    return;
  }

  // 1. Create MCP client
  const client = new Client({
    name: "erpbridge-ai-agent",
    version: "0.1.0"
  });

  const serverPath = fileURLToPath(
    new URL("./index.js", import.meta.url)
  );

  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [serverPath]
  });

  try {
    // 2. Connect to MCP server
    await client.connect(transport);
    console.log("Connected to ERPBridge MCP Server!");

    // 3. Discover available tools
    const { tools } = await client.listTools();

    const allowed = new Set([
      "get_inventory",
      "find_low_stock",
      "get_supplier"
    ]);

    const aiTools: Tool[] = tools
      .filter(tool => allowed.has(tool.name))
      .map(tool => ({
        type: "function",
        function: {
          name: tool.name,
          description: tool.description ?? "",
          parameters:
            tool.inputSchema as Tool["function"]["parameters"]
        }
      }));

    // 4. Conversation instructions
    const messages: Message[] = [
      {
        role: "system",
        content: `You are ERPBridge AI, an enterprise inventory assistant.

RULES:
1. Always use MCP tools for inventory and supplier questions.
2. Never invent stock quantities or supplier information.
3. A supplier_code is NOT a supplier name.
4. Use get_supplier when supplier details are required.
5. Low-stock means available <= reorder_point.
6. Never claim all items are strictly below their reorder points.
7. If a tool fails, report the failure rather than guessing.
8. Give accurate, concise answers based on retrieved records.
9. Do not claim that purchase orders were created.`
      },
      {
        role: "user",
        content: question
      }
    ];

    let usedTool = false;
    let verifiedSupplierReport: string | null = null;

    // Detect whether supplier details are requested
    const needsSuppliers =
      /\bsuppliers?\b|\bvendors?\b|\bwho supplies\b|\bsupplied by\b/i
        .test(question);

    // 5. AI tool-calling loop
    for (let round = 0; round < 5; round++) {
      const response = await ollama.chat({
        model: MODEL,
        messages,
        tools: aiTools,
        think: false,
        stream: false
      });

      messages.push(response.message);

      const calls = response.message.tool_calls ?? [];

      // No further tool calls
      if (calls.length === 0) {
        if (!usedTool) {
          console.log(
            "\nWarning: No MCP tool was called. " +
            "Inventory information is unverified."
          );
        }

        console.log("\nAI Answer:\n");
        console.log(
          response.message.content || "No answer returned."
        );
        return;
      }

      // 6. Execute requested MCP tools
      for (const call of calls) {
        const name = call.function.name;

        if (!allowed.has(name)) {
          throw new Error(`Unauthorized tool: ${name}`);
        }

        const args = call.function.arguments;

        if (
          !args ||
          typeof args !== "object" ||
          Array.isArray(args)
        ) {
          throw new Error("Invalid tool arguments");
        }

        console.log(`\nAI selected tool: ${name}`);

        const result = await client.callTool({
          name,
          arguments: args
        });

        usedTool = true;

        if (result.isError) {
          console.error(
            `MCP tool ${name} returned an error.`
          );
        }

        let toolData: unknown = result.isError
          ? { error: result.content }
          : result.structuredContent ?? result.content;

        // 7. Automatically enrich low-stock results
        // with real supplier names when requested
        if (
          name === "find_low_stock" &&
          needsSuppliers &&
          !result.isError
        ) {
          const inventory = result.structuredContent as {
            items?: InventoryItem[];
          } | undefined;

          if (
            !Array.isArray(inventory?.items) ||
            !inventory.items.every(item =>
              item !== null &&
              typeof item === "object" &&
              typeof item.sku === "string" &&
              typeof item.name === "string" &&
              typeof item.available === "string" &&
              typeof item.reorder_point === "number" &&
              typeof item.supplier_code === "string"
            )
          ) {
            throw new Error(
              "Invalid inventory data returned by MCP server."
            );
          }

          const supplierNames = new Map<string, string>();

          // Get unique supplier codes
          const supplierCodes = new Set(
            inventory.items.map(item => item.supplier_code)
          );

          // 8. Retrieve each supplier using MCP
          for (const code of supplierCodes) {
            console.log(
              `Fetching supplier via MCP: ${code}`
            );

            const supplierResult = await client.callTool({
              name: "get_supplier",
              arguments: { code }
            });

            if (supplierResult.isError) {
              throw new Error(
                `Supplier lookup failed for ${code}`
              );
            }

            const supplierData =
              supplierResult.structuredContent as {
                supplier?: {
                  name?: string;
                };
              } | undefined;

            const supplierName =
              supplierData?.supplier?.name;

            if (
              typeof supplierName !== "string" ||
              supplierName.trim() === ""
            ) {
              throw new Error(
                `Could not resolve supplier ${code}`
              );
            }

            supplierNames.set(code, supplierName);
          }

          // 9. Combine products with verified suppliers
          const enrichedItems = inventory.items.map(
            item => ({
              ...item,
              supplier_name:
                supplierNames.get(item.supplier_code)
            })
          );

          toolData = {
            items: enrichedItems,
            count: enrichedItems.length,
            rule: "available <= reorder_point"
          };

          // 10. Generate deterministic report
          verifiedSupplierReport =
            enrichedItems.length === 0
              ? "No products are at or below their reorder points."
              : enrichedItems
                  .map((item, index) => {
                    const available = Number(item.available);
                    const shortfall = Math.max(
                      0,
                      item.reorder_point - available
                    );

                    return `${index + 1}. ${item.name}
   SKU: ${item.sku}
   Available Quantity: ${item.available}
   Reorder Point: ${item.reorder_point}
   Shortfall: ${shortfall}
   Supplier: ${item.supplier_name}`;
                  })
                  .join("\n\n");
        }

        // 11. Return tool results to AI conversation
        messages.push({
          role: "tool",
          tool_name: name,
          content: JSON.stringify(toolData)
        });
      }

      // For the verified supplier workflow,
      // display actual database results directly.
      // This avoids incorrect AI summaries.
      if (verifiedSupplierReport !== null) {
        console.log("\nVerified Inventory Report:\n");
        console.log(verifiedSupplierReport);
        console.log(
          "\nRule: Available quantity <= reorder point"
        );
        return;
      }
    }

    console.log(
      "Maximum tool-calling rounds reached."
    );
  } finally {
    // 12. Close MCP connection
    await client.close();
  }
}

main().catch(error => {
  console.error(
    "Agent error:",
    error instanceof Error ? error.message : error
  );
  process.exitCode = 1;
});
