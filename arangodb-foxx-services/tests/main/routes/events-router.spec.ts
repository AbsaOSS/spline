/*
 * Copyright 2026 ABSA Group Limited
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

import { eventsRouter } from '../../../src/main/routes/events-router'
import { store } from '../../../src/main/services/store'
import { TxManager } from '../../../src/main/services/txm'


jest.mock('@arangodb', () => ({
    aql: jest.fn(),
    db: { _query: () => ({ next: () => ({}) }) },
}))
jest.mock('@arangodb/foxx', () => ({
    createRouter: () => {
        const endpoint = new Proxy({}, { get: () => () => endpoint })
        return { get: () => endpoint, post: jest.fn(() => endpoint) }
    }
}), { virtual: true })
jest.mock('../../../src/main/services/store', () => ({
    store: { getDocByKey: jest.fn(), insertOne: jest.fn() }
}))
jest.mock('../../../src/main/services/txm', () => ({
    TxManager: { startRead: jest.fn(), startWrite: jest.fn(), commit: jest.fn(), rollback: jest.fn() }
}))

const postEvent = (eventsRouter.post as jest.Mock).mock.calls[0][1]
const mockGetDocByKey = store.getDocByKey as jest.Mock

const req = { body: { _key: 'event-1', planKey: 'plan-1' } }
const res = { status: jest.fn() }

beforeEach(() => {
    jest.resetAllMocks()
})

test('POST execution event should respond with 201 when the execution plan exists', () => {
    mockGetDocByKey.mockReturnValue({ _id: 'executionPlan/plan-1', _key: 'plan-1', systemInfo: {} })

    postEvent(req, res)

    expect(store.insertOne).toHaveBeenCalledTimes(2)
    expect(TxManager.commit).toHaveBeenCalledTimes(1)
    expect(res.status).toHaveBeenCalledWith('created')
})

test('POST execution event should fail with 404 and store nothing when the execution plan is missing', () => {
    mockGetDocByKey.mockReturnValue(null)

    expect(() => postEvent(req, res)).toThrow(expect.objectContaining({
        statusCode: 404,
        message: 'Execution plan with ID plan-1 not found',
    }))

    expect(res.status).not.toHaveBeenCalled()
    expect(TxManager.startWrite).not.toHaveBeenCalled()
    expect(store.insertOne).not.toHaveBeenCalled()
})

test('POST execution event should propagate other errors', () => {
    const err = new Error('boom')
    mockGetDocByKey.mockImplementation(() => {
        throw err
    })

    expect(() => postEvent(req, res)).toThrow(err)
})
