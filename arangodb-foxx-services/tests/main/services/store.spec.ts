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

import { db } from '@arangodb'
import { CollectionName, ReadTxInfo } from '../../../src/main/persistence/model'
import { store } from '../../../src/main/services/store'


jest.mock('@arangodb', () => ({
    db: {
        _collection: jest.fn(),
        _document: jest.fn(),
    },
    errors: {
        ERROR_ARANGO_DOCUMENT_NOT_FOUND: { code: 1202 },
    },
}))

const mockDocument = db._document as jest.Mock
const rtxInfo: ReadTxInfo = { num: 10, liveTxIds: ['live-tx'] }

const getPlan = (rtx?: ReadTxInfo) => store.getDocByKey(CollectionName.ExecutionPlan, 'foo', rtx)

beforeEach(() => {
    mockDocument.mockReset()
})

test('getDocByKey() should return an existing document', () => {
    const doc = { _key: 'foo' }
    mockDocument.mockReturnValue(doc)

    expect(getPlan()).toBe(doc)
    expect(mockDocument).toHaveBeenCalledWith('executionPlan/foo')
})

test('getDocByKey() should return null when the document is missing', () => {
    mockDocument.mockImplementation(() => {
        throw Object.assign(new Error('document not found'), { errorNum: 1202 })
    })

    expect(getPlan()).toBeNull()
    expect(getPlan(rtxInfo)).toBeNull()
})

test.each([
    ['ArangoDB', Object.assign(new Error('collection not found'), { errorNum: 1203 })],
    ['non-ArangoDB', new Error('boom')],
])('getDocByKey() should propagate unrelated %s errors', (_, err) => {
    mockDocument.mockImplementation(() => {
        throw err
    })

    expect(() => getPlan()).toThrow(err)
})

test('getDocByKey() should return a document visible from the read transaction', () => {
    const doc = { _key: 'foo', _txInfo: { num: 9, uid: 'committed-tx' } }
    mockDocument.mockReturnValue(doc)

    expect(getPlan(rtxInfo)).toBe(doc)
})

test.each([
    ['later', { num: 11, uid: 'later-tx' }],
    ['uncommitted', { num: 9, uid: 'live-tx' }],
])('getDocByKey() should return null for a document written by a %s transaction', (_, txInfo) => {
    mockDocument.mockReturnValue({ _key: 'foo', _txInfo: txInfo })

    expect(getPlan(rtxInfo)).toBeNull()
})
