"use strict";

const { CustomerContact } = require("./customer-contact.model");

async function syncCustomerContact(customer) {
  const tenantId = customer.tenantId;
  const email = customer.email.trim().toLowerCase();
  return CustomerContact.findOneAndUpdate(
    { tenantId, email },
    {
      $set: {
        tenantId,
        userId: customer._id,
        name: customer.name,
        email,
        isActive: true,
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  );
}

exports.syncCustomerContact = syncCustomerContact;
