import { createPool } from "./src/createPool";

// Define file path to save pool ID
const main = async () => {
  try {
    console.log(
      "|-------------------------------------------------------------------------------------|"
    );
    console.log(
      "|-------------------------------------Starting...-------------------------------------|"
    );
    console.log(
      "|-------------------------------------------------------------------------------------|"
    );
    await createPool();

    console.log("--Pool is created in Raydium");
  } catch (err) {
    console.error("❌ Error:", err);
  }
};
main();
