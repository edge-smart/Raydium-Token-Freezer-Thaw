import fs from "fs";
export const POOL_ID = JSON.parse(
  fs.readFileSync("src/json/pool.json", "utf-8")
).POOL_ID;
// export const POOL_ID = "GbK8cv7J867riQBvg3CYxDsoQS3C2a9YydxgwoyFrJra";
export const TOKEN_MINT_ADDRESS = JSON.parse(
  fs.readFileSync("src/json/mint.json", "utf-8")
).MINT;
// export const TOKEN_MINT_ADDRESS = "CxT68U2pdcTs72TbGfnQUUJpuioF9qt2safW7oNAULe7";
export const DEVNET = "devnet";
export const MAINNET = "mainnet-beta";
export const MINT_AMOUNT = 1_000_000_0;
export const CREATE_POOL_TOKEN_AMOUNT = 9_000_000;
export const CREATE_POOL_SOL_AMOUNT = 0.1;
export const SWAP_SOL_AMOUNT = 0.01;
export const SWAP_TOKEN_AMOUNT = 9_000_00;

export const LIQUIDITY_SOL_AMOUNT = 0.001;
