
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { fileURLToPath } from "node:url";

// Create our MCP client
const client = new Client({
    name: "erpbridge-client",
    version: "0.1.0"
});

async function main() {
    // Locate and launch our existing MCP server
    const serverPath = fileURLToPath(
        new URL("./index.js", import.meta.url)
    );

    const transport = new StdioClientTransport({
        command: process.execPath,
        args: [serverPath]
    });

    try {
        // Connect client to server
        await client.connect(transport);
        console.log("Connected to ERPBridge MCP Server!");

        // Discover available MCP tools
        const { tools } = await client.listTools();

        console.log("\nAvailable tools:");
        for (const tool of tools) {
            console.log(`- ${tool.name}: ${tool.description}`);
        }

        // Call the low-stock inventory tool
        const result = await client.callTool({
            name: "find_low_stock",
            arguments: {}
        });

        if (result.isError) {
            throw new Error(JSON.stringify(result.content));
        }

        console.log("\nLow-stock inventory:");
        console.log(
            JSON.stringify(
                result.structuredContent ?? result.content,
                null,
                2
            )
        );
    } finally {
        // Close connection and stop spawned server
        await client.close();
    }
}

main().catch((error) => {
    console.error("Client error:", error);
    process.exitCode = 1;
});
