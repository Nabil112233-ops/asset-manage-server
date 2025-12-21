require('dotenv').config();
const stripe = require('stripe')(process.env.STRIPE_SECRET_KEY);
const { MongoClient, ServerApiVersion, ObjectId } = require('mongodb');
const express = require('express')
const cors = require('cors')
const jwt = require('jsonwebtoken');
const app = express()
const port = process.env.PORT || 5000


//middileware
app.use(cors());
app.use(express.json())

const verifyToken = (req, res, next) => {
    const authHeader = req.headers.authorization;
    if (!authHeader) return res.status(401).send({ message: "Unauthorized" });

    const token = authHeader.split(" ")[1];
    jwt.verify(token, process.env.JWT_SECRET, (err, decoded) => {
        if (err) return res.status(403).send({ message: "Forbidden" });
        req.decoded = decoded;
        next();
    });
};

const uri = process.env.MONGO_URI;

// Create a MongoClient with a MongoClientOptions object to set the Stable API version
const client = new MongoClient(uri, {
    serverApi: {
        version: ServerApiVersion.v1,
        strict: true,
        deprecationErrors: true,
    }
});

async function run() {
    try {
        // Connect the client to the server	(optional starting in v4.7)
        await client.connect();
        // Send a ping to confirm a successful connection
        // await client.db("admin").command({ ping: 1 });
        console.log("Pinged your deployment. You successfully connected to MongoDB!");

        const database = client.db('asset-verse')
        const packages = database.collection('packages')
        const usersCollection = database.collection('users')
        const assetsCollection = database.collection('assets')
        const requestsCollection = database.collection('requests');
        const affiliationsCollection = database.collection('employeeAffiliations');

        app.get('/packages', async (req, res) => {
            const result = await packages.find().toArray()
            res.send(result)
        })

        app.get('/all-available-assets', verifyToken, async (req, res) => {
            const result = await assetsCollection.find({ quantity: { $gt: 0 } }).toArray();
            res.send(result);
        });

        app.get('/user-profile/:email', verifyToken, async (req, res) => {
            const email = req.params.email;
            const query = { email: email };
            const user = await usersCollection.findOne(query);
            res.send(user);
        });

        app.get('/hr-requests/:email', verifyToken, async (req, res) => {
            const email = req.params.email;
            const result = await requestsCollection.find({ hrEmail: email }).toArray();
            res.send(result);
        });

        app.get('/my-team/:email', verifyToken, async (req, res) => {
            const email = req.params.email;

            const affiliation = await affiliationsCollection.findOne({ employeeEmail: email });

            if (!affiliation) {
                return res.send({ noCompany: true });
            }

            const teamAffiliations = await affiliationsCollection.find({ hrEmail: affiliation.hrEmail }).toArray();
            const teamEmails = teamAffiliations.map(a => a.employeeEmail);

            const teamMembers = await usersCollection.find({ email: { $in: teamEmails } }).toArray();

            res.send({ teamMembers, companyName: affiliation.companyName });
        });

        app.get('/my-assets/:email', verifyToken, async (req, res) => {
            const email = req.params.email;
            const result = await requestsCollection.find({ requesterEmail: email }).toArray();
            res.send(result);
        });

        app.post('/asset-requests', verifyToken, async (req, res) => {
            const request = req.body;
            const result = await requestsCollection.insertOne(request);
            res.send(result);
        });

        app.post("/jwt", async (req, res) => {
            const user = req.body;
            const token = jwt.sign({ email: user.email }, process.env.JWT_SECRET, {
                expiresIn: "7d",
            });
            res.send({ token });
        });

        app.post("/users/hr", async (req, res) => {
            const hr = req.body;
            const exists = await usersCollection.findOne({ email: hr.email });
            if (exists) return res.send({ message: "HR already exists" });

            const result = await usersCollection.insertOne(hr);
            res.send(result);
        });

        app.post("/users/employee", async (req, res) => {
            const employee = req.body;
            const exists = await usersCollection.findOne({ email: employee.email });
            if (exists) return res.send({ message: "Employee already exists" });

            const result = await usersCollection.insertOne(employee);
            res.send(result);
        });

        app.get("/users/role/:email", verifyToken, async (req, res) => {
            const email = req.params.email;
            const user = await usersCollection.findOne({ email });
            res.send({ role: user?.role });
        });

        app.get('/my-employees/:email', verifyToken, async (req, res) => {
            const email = req.params.email;
            const result = await affiliationsCollection.find({ hrEmail: email }).toArray();

            const employeeEmails = result.map(aff => aff.employeeEmail);
            const users = await usersCollection.find({ email: { $in: employeeEmails } }).toArray();

            const combinedData = result.map(aff => {
                const userDetail = users.find(u => u.email === aff.employeeEmail);
                return { ...aff, photo: userDetail?.photo, name: userDetail?.name || 'Unknown' };
            });

            res.send(combinedData);
        });

        // Payment 
        app.post('/create-payment-intent', verifyToken, async (req, res) => {
            const { price } = req.body;
            const amount = parseInt(price * 100);

            const paymentIntent = await stripe.paymentIntents.create({
                amount: amount,
                currency: 'usd',
                payment_method_types: ['card']
            });

            res.send({ clientSecret: paymentIntent.client_secret });
        });

        // Update package after payment
        app.patch('/update-package-after-payment', verifyToken, async (req, res) => {
            const { email, newLimit } = req.body;
            const result = await usersCollection.updateOne(
                { email: email },
                { $set: { packageLimit: newLimit } }
            );
            res.send(result);
        });

        app.post('/assets', verifyToken, async (req, res) => {
            const asset = req.body;
            asset.availableQuantity = asset.quantity;
            const result = await assetsCollection.insertOne(asset);
            res.send(result);
        });

        app.get('/assets/:email', verifyToken, async (req, res) => {
            const email = req.params.email;
            const query = { hrEmail: email };
            const result = await assetsCollection.find(query).toArray();
            res.send(result);
        });

        app.delete('/assets/:id', verifyToken, async (req, res) => {
            const id = req.params.id;
            const query = { _id: new ObjectId(id) };
            const result = await assetsCollection.deleteOne(query);
            res.send(result);
        });

        app.patch('/update-profile/:email', verifyToken, async (req, res) => {
            const email = req.params.email;
            const { name, dob, photo } = req.body;
            const filter = { email: email };
            const updateDoc = {
                $set: {
                    name: name,
                    dob: dob,
                    photo: photo
                },
            };
            const result = await usersCollection.updateOne(filter, updateDoc);
            res.send(result);
        });

        app.patch('/update-hr-profile/:email', verifyToken, async (req, res) => {
            const email = req.params.email;
            const { name, companyName, companyLogo } = req.body;

            const filter = { email: email };
            const updateDoc = {
                $set: {
                    name: name,
                    companyName: companyName,
                    companyLogo: companyLogo,
                },
            };

            const result = await usersCollection.updateOne(filter, updateDoc);
            res.send(result);
        });

        app.patch('/return-asset/:id', verifyToken, async (req, res) => {
            const requestId = req.params.id;
            const { assetId } = req.body;

            const requestUpdate = await requestsCollection.updateOne(
                { _id: new ObjectId(requestId) },
                { $set: { status: 'returned', returnDate: new Date().toISOString() } }
            );

            if (requestUpdate.modifiedCount > 0) {
                await assetsCollection.updateOne(
                    { _id: new ObjectId(assetId) },
                    { $inc: { quantity: 1 } }
                );
                res.send({ success: true });
            } else {
                res.status(400).send({ message: "Failed to return asset" });
            }
        });

        app.delete('/remove-employee/:id', verifyToken, async (req, res) => {
            const id = req.params.id;
            const { hrEmail } = req.query;

            const deleteResult = await affiliationsCollection.deleteOne({ _id: new ObjectId(id) });

            if (deleteResult.deletedCount > 0) {
                await usersCollection.updateOne(
                    { email: hrEmail },
                    { $inc: { currentEmployees: -1 } }
                );
                res.send({ success: true });
            } else {
                res.status(404).send({ message: "Employee not found" });
            }
        });

        app.patch('/upgrade-package', verifyToken, async (req, res) => {
            const { email, newLimit } = req.body;
            const result = await usersCollection.updateOne(
                { email: email },
                { $set: { packageLimit: newLimit } }
            );
            res.send(result);
        });

        app.patch('/reject-request/:id', verifyToken, async (req, res) => {
            const requestId = req.params.id;
            const filter = { _id: new ObjectId(requestId) };
            const updateDoc = {
                $set: { status: 'rejected' },
            };
            const result = await requestsCollection.updateOne(filter, updateDoc);
            res.send(result);
        });

        app.put('/assets/:id', verifyToken, async (req, res) => {
            const id = req.params.id;
            const filter = { _id: new ObjectId(id) };
            const updatedAsset = req.body;
            const updateDoc = {
                $set: {
                    productName: updatedAsset.productName,
                    productType: updatedAsset.productType,
                    quantity: updatedAsset.quantity,
                },
            };
            const result = await assetsCollection.updateOne(filter, updateDoc);
            res.send(result);
        });

        app.patch('/return-asset/:id', verifyToken, async (req, res) => {
            const requestId = req.params.id;
            const { assetId } = req.body;

            await requestsCollection.updateOne(
                { _id: new ObjectId(requestId) },
                { $set: { status: 'returned' } }
            );

            await assetsCollection.updateOne(
                { _id: new ObjectId(assetId) },
                { $inc: { quantity: 1 } }
            );

            res.send({ success: true });
        });

        app.patch('/approve-request/:id', verifyToken, async (req, res) => {
            const requestId = req.params.id;
            const { assetId, employeeEmail, hrEmail, companyName } = req.body;

            // Check Package Limit
            const hr = await usersCollection.findOne({ email: hrEmail });

            // Employee afilieated check
            const isAffiliated = await affiliationsCollection.findOne({
                employeeEmail: employeeEmail,
                hrEmail: hrEmail
            });

            // If employee is new and limit is finished
            if (!isAffiliated && hr.currentEmployees >= hr.packageLimit) {
                return res.send({ success: false, message: "Package limit reached! Please upgrade." });
            }

            // Decrase asset quantity
            const assetUpdate = await assetsCollection.updateOne(
                { _id: new ObjectId(assetId) },
                { $inc: { quantity: -1 } }
            );

            // Update request status
            const requestUpdate = await requestsCollection.updateOne(
                { _id: new ObjectId(requestId) },
                { $set: { status: 'approved', approvalDate: new Date().toISOString() } }
            );

            // If employee is new so that afiliation create and incrase hr-count
            if (!isAffiliated) {
                await affiliationsCollection.insertOne({
                    employeeEmail,
                    hrEmail,
                    companyName,
                    affiliationDate: new Date().toISOString(),
                    status: 'active'
                });

                await usersCollection.updateOne(
                    { email: hrEmail },
                    { $inc: { currentEmployees: 1 } }
                );
            }

            res.send({ success: true });
        });

    } finally {
        // Ensures that the client will close when you finish/error
        // await client.close();
    }
}
run().catch(console.dir);

app.listen(port, () => {
    console.log(`Server running on port ${port}`)
})