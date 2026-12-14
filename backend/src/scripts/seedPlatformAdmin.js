"use strict";

const { seedSuperAdmin } = require("./seedSuperAdmin");

if (require.main === module) {
  void seedSuperAdmin("PLATFORM_ADMIN");
}
