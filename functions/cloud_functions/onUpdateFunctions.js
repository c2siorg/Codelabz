const { db } = require("../auth");
const { FieldValue } = require("firebase-admin/firestore");
const _ = require("lodash");

exports.addOrgUserHandler = async event => {
  try {
    if (!event.data) {
      return console.log("No change associated with the update event");
    }

    const newValue = _.omit(event.data.after.data(), [
      "createdAt",
      "updatedAt"
    ]);
    const previousValue = _.omit(event.data.before.data(), [
      "createdAt",
      "updatedAt"
    ]);
    const newUsersList = Object.keys(newValue);
    const previousUsersList = Object.keys(previousValue);

    //check if the new array has a new user
    /**example
     * newUsersList = [1,2,3]
     * previousUsersList = [1,2]
     * addedUser = [3]
     * @type {array<string>}
     */
    const addedUser = _.difference(newUsersList, previousUsersList);

    //check if the new array has removed user
    /**example
     * newUsersList = [1,2]
     * previousUsersList = [1,2,3]
     * removedUser = [3]
     * @type {array<string>}
     */
    const removedUser = _.difference(previousUsersList, newUsersList);

    const addedUpdates = addedUser.map(userId =>
      db
        .collection("cl_user")
        .doc(userId)
        .update({
          organizations: FieldValue.arrayUnion(event.params.org_handle)
        })
        .then(() =>
          console.log(
            `user [${userId}] successfully updated. Added [${event.params.org_handle}] to organizations.`
          )
        )
    );
    const removedUpdates = removedUser.map(userId =>
      db
        .collection("cl_user")
        .doc(userId)
        .update({
          organizations: FieldValue.arrayRemove(event.params.org_handle)
        })
        .then(() =>
          console.log(
            `user [${userId}] successfully updated. Removed [${event.params.org_handle}] from organizations.`
          )
        )
    );

    const membershipUpdates = [...addedUpdates, ...removedUpdates];
    if (membershipUpdates.length === 0) {
      return console.log("No new added users or removed users");
    }

    await Promise.all(membershipUpdates);
    return console.log(`Updated ${membershipUpdates.length} organization users`);
  } catch (e) {
    return console.log(e);
  }
};
