import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";

export default buildModule("NFTPerpsModule", (m) => {
  const priceSigner = m.getParameter("priceSigner", m.getAccount(0));

  const nftPerps = m.contract("NFTPerps", [priceSigner]);

  return { nftPerps };
});
